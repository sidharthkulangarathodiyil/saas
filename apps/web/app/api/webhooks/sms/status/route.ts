/**
 * Twilio delivery status callbacks (queued, sent, delivered, undelivered, failed).
 * Signature-checked; updates the matching message's status. Always answers 200 once the signature is good.
 */
import { verifyTwilioSignature } from '@keyline/core';
import { getPool, withOrg } from '@keyline/db';

export async function POST(req: Request) {
  const form = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const url = `${process.env.APP_BASE_URL}/api/webhooks/sms/status`;
  if (!verifyTwilioSignature(url, form, req.headers.get('x-twilio-signature'), process.env.SMS_PROVIDER_API_KEY ?? '')) return new Response('bad signature', { status: 403 });

  const sid = form.MessageSid ?? form.SmsSid, status = (form.MessageStatus ?? form.SmsStatus ?? '').slice(0, 30);
  if (!sid || !status) return new Response('ok');

  // The callback has no org; look the message up by Twilio's id (security definer, 0014).
  const m = (await getPool().query<{ org_id: string }>('select org_id from message_by_provider_id($1)', [sid])).rows[0];
  if (m) await withOrg(m.org_id, (tx) => tx.query(`update messages set status = $2 where provider_message_id = $1 and channel = 'sms' and direction = 'outbound'
       and coalesce(status, '') not in ('delivered', 'undelivered', 'failed')`, [sid, status]));
  return new Response('ok');
}
