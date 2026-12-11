'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { can, cemPermission, signUnsubToken, toISODate, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';
import { getPool, withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { sendAgentEmail } from '@/lib/mail';
import { sendSms } from '@/lib/sms';
import { isDemoOrg } from '@/lib/demo';

const Input = z.object({
  contactId: z.string().uuid(),
  outcome: z.enum(['great', 'later', 'no_answer', 'not_interested']),
  body: z.string().max(4000).optional().default(''),
  followUpDays: z.coerce.number().int().min(0).max(365).optional(),
});

export type AfterCallState = { ok?: boolean; error?: string };

export async function saveAfterCall(_p: AfterCallState, form: FormData): Promise<AfterCallState> {
  const actor = await requireActor();
  const v = Input.safeParse(Object.fromEntries(form));
  if (!v.success) return { error: 'Pick how it went.' };
  const { contactId, outcome, body, followUpDays } = v.data;
  return withOrg(actor.orgId, async (tx) => {
    const owner = await tx.query<{ assigned_user_id: string | null }>('select assigned_user_id from contacts where id = $1', [contactId]);
    const ownerId = owner.rows[0]?.assigned_user_id;
    if (!ownerId || !can(actor, 'people.write', { orgId: actor.orgId, ownerUserId: ownerId })) return { error: "You can't update this person." };
    const follow = followUpDays ? new Date(Date.now() + followUpDays * 86400_000).toISOString().slice(0, 10) : null;
    await tx.query(
      `insert into contact_notes (org_id, contact_id, user_id, kind, outcome, body, follow_up_on) values ($1,$2,$3,'call',$4,$5,$6)`,
      [actor.orgId, contactId, actor.userId, outcome, body || null, follow]);
    if (outcome === 'not_interested') {
      // Asked not to be called: internal do-not-call list, honoured right away (law allows up to 14 days).
      await tx.query(
        `insert into call_permissions (contact_id, org_id, on_internal_dnc, computed_status) values ($1,$2,true,'blocked')
         on conflict (contact_id) do update set on_internal_dnc = true, computed_status = 'blocked', updated_at = now()`,
        [contactId, actor.orgId]);
    }
    await tx.query(
      `update call_tasks set outcome = $3, completed_at = now() where contact_id = $1 and user_id = $2 and for_date = current_date`,
      [contactId, actor.userId, outcome === 'great' ? 'called' : outcome === 'not_interested' ? 'not_interested' : 'snoozed']);
    revalidatePath(`/contacts/${contactId}`); revalidatePath('/today');
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Email or text one person. Permission is checked here on the server (CASL via cemPermission), never trusted
// from the page. Replying also clears their waiting replies from Inbox and Today.
// ---------------------------------------------------------------------------------------------------------------

const Msg = z.object({
  contactId: z.string().uuid(),
  channel: z.enum(['email', 'sms']),
  subject: z.string().trim().max(160).optional().default(''),
  body: z.string().trim().min(1, 'Write a message first.').max(4000),
});

export type SendState = { ok?: string; error?: string };

export async function sendMessage(_p: SendState, form: FormData): Promise<SendState> {
  const actor = await requireActor();
  const v = Msg.safeParse(Object.fromEntries(form));
  if (!v.success) return { error: v.error.issues[0]?.message ?? 'Check the message.' };
  const { contactId, channel, subject, body } = v.data;
  if (channel === 'email' && !subject) return { error: 'Add a subject.' };

  const person = await withOrg(actor.orgId, async (tx) => (await tx.query<{
    first_name: string | null; email: string | null; mobile_e164: string | null; assigned_user_id: string | null;
    consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null }>(
    `select c.first_name, c.email::text, c.mobile_e164, c.assigned_user_id,
       (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect)) from consents where contact_id = c.id) as consents,
       (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text)) from consent_withdrawals where contact_id = c.id) as withdrawals
     from contacts c where c.id = $1 and c.status = 'active'`, [contactId])).rows[0]);
  if (!person?.assigned_user_id || !can(actor, 'people.write', { orgId: actor.orgId, ownerUserId: person.assigned_user_id })) return { error: "You can't message this person." };
  const to = channel === 'email' ? person.email : person.mobile_e164;
  if (!to) return { error: channel === 'email' ? 'No email address on file.' : 'No mobile number on file.' };
  const perm = cemPermission(person.consents ?? [], person.withdrawals ?? [], channel, toISODate(new Date()));
  if (!perm.allowed) return { error: `You can't ${channel === 'email' ? 'email' : 'text'} ${person.first_name ?? 'them'}: ${perm.reason}` };

  const sender = (await getPool().query<{ full_name: string | null; email: string; brokerage: string | null; address: string }>(
    `select u.full_name, u.email::text, o.brokerage_name as brokerage, o.mailing_address as address
     from users u join organizations o on o.id = $2 where u.id = $1`, [actor.userId, actor.orgId])).rows[0]!;
  const agentName = sender.full_name ?? 'Your agent';

  let status: 'sent' | 'demo' | 'not_configured';
  if (await isDemoOrg(actor.orgId)) status = 'demo';
  else if (channel === 'email') {
    const base = process.env.APP_BASE_URL ?? '';
    const unsub = signUnsubToken({ c: contactId, o: actor.orgId, ch: 'email' }, process.env.AUTH_SECRET ?? '');
    status = await sendAgentEmail({ to, agentName, agentEmail: sender.email, subject, text: body,
      footer: [agentName, sender.brokerage, sender.address].filter(Boolean).join('\n'), unsubUrl: `${base}/u/${unsub}` });
  } else {
    const id = await sendSms(to, `${body}\n– ${agentName}${sender.brokerage ? `, ${sender.brokerage}` : ''}. Reply STOP to opt out.`);
    status = id === 'dev' ? 'not_configured' : 'sent';
  }

  await withOrg(actor.orgId, async (tx) => {
    await tx.query(
      `insert into messages (org_id, contact_id, channel, direction, author, body, status, user_id) values ($1,$2,$3,'outbound','agent',$4,$5,$6)`,
      [actor.orgId, contactId, channel, channel === 'email' ? `${subject}\n\n${body}` : body, status, actor.userId]);
    await tx.query(`update messages set handled_at = now() where contact_id = $1 and direction = 'inbound' and handled_at is null`, [contactId]);
    await tx.query(`update call_tasks set outcome = $3, completed_at = now() where contact_id = $1 and user_id = $2 and for_date = current_date`,
      [contactId, actor.userId, channel === 'email' ? 'emailed' : 'texted']);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'message.sent',$3)`,
      [actor.orgId, actor.userId, JSON.stringify({ contact_id: contactId, channel, status })]);
  });
  revalidatePath(`/contacts/${contactId}`); revalidatePath('/today'); revalidatePath('/inbox');
  const what = channel === 'email' ? 'Email' : 'Text';
  return { ok: status === 'sent' ? `${what} sent to ${person.first_name ?? 'them'}.`
    : status === 'demo' ? `Demo: ${what.toLowerCase()} saved to the story. Nothing leaves the server in the demo.`
    : `${what} saved to the story, but ${channel === 'email' ? 'email (Postmark)' : 'texting (Twilio)'} isn't connected yet, so it wasn't delivered.` };
}

const Note = z.object({ contactId: z.string().uuid(), body: z.string().trim().min(1, 'Write a note first.').max(4000) });

export async function saveNote(_p: SendState, form: FormData): Promise<SendState> {
  const actor = await requireActor();
  const v = Note.safeParse(Object.fromEntries(form));
  if (!v.success) return { error: v.error.issues[0]?.message ?? 'Check the note.' };
  return withOrg(actor.orgId, async (tx) => {
    const owner = (await tx.query<{ assigned_user_id: string | null }>('select assigned_user_id from contacts where id = $1', [v.data.contactId])).rows[0]?.assigned_user_id;
    if (!owner || !can(actor, 'people.write', { orgId: actor.orgId, ownerUserId: owner })) return { error: "You can't update this person." };
    await tx.query(`insert into contact_notes (org_id, contact_id, user_id, kind, body) values ($1,$2,$3,'note',$4)`, [actor.orgId, v.data.contactId, actor.userId, v.data.body]);
    revalidatePath(`/contacts/${v.data.contactId}`);
    return { ok: 'Note saved.' };
  });
}

/** Birthday (agent-entered). Kept as a date only; shown as "in N days" on Today and the profile. */
export async function saveBirthday(contactId: string, birthday: string | null) {
  const a = await requireActor();
  if (birthday && !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return;
  await withOrg(a.orgId, (tx) => tx.query(`update contacts set birthday = $2, birthday_source = case when $2::date is null then null else 'agent' end where id = $1`, [contactId, birthday]));
  revalidatePath(`/contacts/${contactId}`);
}
