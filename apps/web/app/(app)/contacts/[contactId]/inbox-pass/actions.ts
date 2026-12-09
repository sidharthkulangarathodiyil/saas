'use server';
import { randomBytes, createHash } from 'node:crypto';
import { can, cemPermission, toISODate, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { sendSms } from '@/lib/sms';

export type PassState = { ok?: boolean; link?: string; error?: string };

/**
 * Inbox Pass by text. The text itself is a commercial message, so it needs an SMS permission basis
 * (e.g. past client within 2 years). Without one, the agent gets a link to share personally instead.
 */
export async function sendInboxPass(_p: PassState, form: FormData): Promise<PassState> {
  const a = await requireActor();
  const contactId = String(form.get('contactId'));
  const token = randomBytes(24).toString('base64url');
  const link = `${process.env.APP_BASE_URL}/pass/${token}`;
  return withOrg(a.orgId, async (tx) => {
    const c = (await tx.query<{ first_name: string | null; mobile_e164: string | null; assigned_user_id: string; agent: string; brokerage: string | null;
      consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null }>(
      `select c.first_name, c.mobile_e164, c.assigned_user_id, coalesce(u.full_name, 'your agent') as agent, o.brokerage_name as brokerage,
        (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text)) from consents where contact_id = c.id) as consents,
        (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text)) from consent_withdrawals where contact_id = c.id) as withdrawals
       from contacts c join organizations o on o.id = c.org_id left join users u on u.id = c.assigned_user_id where c.id = $1`, [contactId])).rows[0];
    if (!c || !can(a, 'message.send', { orgId: a.orgId, ownerUserId: c.assigned_user_id })) return { error: "You can't message this person." };
    const smsOk = !!c.mobile_e164 && cemPermission(c.consents ?? [], c.withdrawals ?? [], 'sms', toISODate(new Date())).allowed;
    await tx.query(`insert into inbox_passes (org_id, contact_id, sent_by, token_hash, channel) values ($1,$2,$3,$4,$5)`,
      [a.orgId, contactId, a.userId, createHash('sha256').update(token).digest('hex'), smsOk ? 'sms' : 'share']);
    if (!smsOk) return { ok: true, link }; // agent shares it from their own phone
    const body = `Hi ${c.first_name ?? 'there'}, it's ${c.agent} (${c.brokerage ?? 'REALTOR®'}). I'll send your home value each month. Tap to make sure it reaches your inbox: ${link} Reply STOP to opt out.`;
    const sid = await sendSms(c.mobile_e164!, body);
    await tx.query(`insert into messages (org_id, contact_id, user_id, channel, direction, author, body, provider_message_id, status)
      values ($1,$2,$3,'sms','outbound','agent',$4,$5,'sent')`, [a.orgId, contactId, a.userId, body, sid]);
    return { ok: true };
  });
}
