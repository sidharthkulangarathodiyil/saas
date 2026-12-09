/** Twilio send. Every text names the sender and says how to stop (CASL + carrier rules). */
import { trackApi } from '@keyline/db';

export async function sendSms(to: string, body: string): Promise<string> {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.SMS_PROVIDER_API_KEY, from = process.env.TWILIO_MESSAGING_SERVICE_SID;
  if (!sid || !token || !from) { console.warn(`[sms] ${to}: ${body}`); return 'dev'; }
  // Canadian SMS bills per 160-character segment (70 with emoji/accents).
  const segments = Math.ceil(body.length / (/[^\x00-\x7F]/.test(body) ? 67 : 153)) || 1;
  const res = await trackApi('twilio', 'sms.send', segments, () => fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST', signal: AbortSignal.timeout(15_000),
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: to, MessagingServiceSid: from, Body: body, StatusCallback: `${process.env.APP_BASE_URL}/api/webhooks/sms/status` }),
  }).then((r) => { if (r.status >= 500) throw new Error(`Twilio HTTP ${r.status}`); return r; }));
  const j = (await res.json()) as { sid?: string; message?: string };
  if (!res.ok || !j.sid) throw new Error(`Twilio: ${j.message ?? res.status}`);
  return j.sid;
}
