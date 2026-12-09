/**
 * Twilio inbound texts. STOP/START (English + French) change permission for every contact with that number,
 * instantly; questions go to the agent's Replies. Signature-checked.
 */
import { handleInboundSms, verifyTwilioSignature } from '@keyline/core';
import { getPool, withOrg } from '@keyline/db';

const twiml = (msg?: string) => new Response(
  `<?xml version="1.0" encoding="UTF-8"?><Response>${msg ? `<Message>${msg.replace(/[<>&]/g, '')}</Message>` : ''}</Response>`,
  { headers: { 'Content-Type': 'text/xml' } });

export async function POST(req: Request) {
  const form = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const url = `${process.env.APP_BASE_URL}/api/webhooks/sms`;
  if (!verifyTwilioSignature(url, form, req.headers.get('x-twilio-signature'), process.env.SMS_PROVIDER_API_KEY ?? '')) return new Response('bad signature', { status: 403 });
  const from = form.From ?? '', body = (form.Body ?? '').slice(0, 1600);
  const matches = (await getPool().query<{ org_id: string; contact_id: string; agent_user_id: string | null; agent_name: string }>(
    'select * from contacts_by_mobile($1)', [from])).rows;
  if (!matches.length) return twiml();

  let reply: string | undefined;
  for (const m of matches) {
    await withOrg(m.org_id, async (tx) => {
      const stopped = (await tx.query(`select 1 from consent_withdrawals where contact_id = $1 and channel in ('sms','all') and applied_at is not null
        and not exists (select 1 from consents where contact_id = $1 and channel in ('sms','all') and basis = 'express' and created_at > consent_withdrawals.requested_at)`, [m.contact_id])).rowCount! > 0;
      const r = handleInboundSms(body, m.agent_name, stopped);
      reply ??= r.reply;
      if (r.smsAllowed === false && !stopped) {
        await tx.query(`insert into consent_withdrawals (org_id, contact_id, channel, requested_at, effective_by, applied_at, source)
          values ($1,$2,'sms',now(),current_date,now(),'reply_stop')`, [m.org_id, m.contact_id]);
      } else if (r.smsAllowed === true) {
        // START is an express request to receive texts again.
        await tx.query(`insert into consents (org_id, contact_id, channel, basis, basis_date, evidence) values ($1,$2,'sms','express',current_date,$3)`,
          [m.org_id, m.contact_id, JSON.stringify({ source: 'reply_start', message_sid: form.MessageSid })]);
      }
      await tx.query(`insert into messages (org_id, contact_id, user_id, channel, direction, author, body, provider_message_id, status, handled_at)
        values ($1,$2,$3,'sms','inbound','homeowner',$4,$5,'received',$6)`,
        [m.org_id, m.contact_id, m.agent_user_id, body, form.MessageSid ?? null, r.toAgent ? null : new Date()]);
    });
  }
  return twiml(reply);
}
