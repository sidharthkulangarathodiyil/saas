'use server';
import { randomBytes, createHash } from 'node:crypto';
import { cemPermission, toISODate, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { sendSms } from '@/lib/sms';
import { isContactUuid, loadContactAccess } from '@/lib/contact-access';

export type PassState = { ok?: boolean; link?: string; demo?: boolean; error?: string };

/**
 * Inbox Pass by text. The text itself is a commercial message, so it needs an SMS permission basis
 * (e.g. past client within 2 years). Without one, the agent gets a link to share personally instead.
 */
export async function sendInboxPass(_p: PassState, form: FormData): Promise<PassState> {
  const a = await requireActor();
  const contactId = form.get('contactId');
  if (!isContactUuid(contactId)) return { error: "You can't message this person." };
  return withOrg(a.orgId, async (tx) => {
    const access = await loadContactAccess(tx, a, contactId, 'message.send', 'update');
    if (!access?.ownerUserId || access.status !== 'active') return { error: "You can't message this person." };
    const c = (await tx.query<{ first_name: string | null; mobile_e164: string | null; agent: string; brokerage: string | null; is_demo: boolean;
      consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null }>(
      `select c.first_name, c.mobile_e164, coalesce(u.full_name, 'your agent') as agent, o.brokerage_name as brokerage, o.is_demo,
        (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect)) from consents where contact_id = c.id) as consents,
        (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text)) from consent_withdrawals where contact_id = c.id) as withdrawals
       from contacts c join organizations o on o.id = c.org_id
       join memberships m on m.org_id = c.org_id and m.user_id = c.assigned_user_id
       join users u on u.id = m.user_id where c.id = $1 and c.org_id = $2`, [contactId, a.orgId])).rows[0];
    if (!c) return { error: "You can't message this person." };
    if (c.is_demo) return { demo: true };
    if (!process.env.APP_BASE_URL) return { error: "Inbox Pass links aren't configured yet." };
    const token = randomBytes(24).toString('base64url');
    const link = new URL(`/pass/${token}`, process.env.APP_BASE_URL).href;
    const smsReady = !!(process.env.TWILIO_ACCOUNT_SID && process.env.SMS_PROVIDER_API_KEY && process.env.TWILIO_MESSAGING_SERVICE_SID);
    const smsOk = smsReady && !!c.mobile_e164 && cemPermission(c.consents ?? [], c.withdrawals ?? [], 'sms', toISODate(new Date())).allowed;
    await tx.query(`insert into inbox_passes (org_id, contact_id, sent_by, token_hash, channel) values ($1,$2,$3,$4,$5)`,
      [a.orgId, contactId, a.userId, createHash('sha256').update(token).digest('hex'), smsOk ? 'sms' : 'share']);
    if (!smsOk) return { ok: true, link };
    const body = `Hi ${c.first_name ?? 'there'}, it's ${c.agent} (${c.brokerage ?? 'REALTOR®'}). I'll send your home value each month. Tap to make sure it reaches your inbox: ${link} Reply STOP to opt out.`;
    const sid = await sendSms(c.mobile_e164!, body);
    await tx.query(`insert into messages (org_id, contact_id, user_id, channel, direction, author, body, provider_message_id, status)
      values ($1,$2,$3,'sms','outbound','agent',$4,$5,'sent')`, [a.orgId, contactId, access.ownerUserId, body, sid]);
    return { ok: true };
  });
}
