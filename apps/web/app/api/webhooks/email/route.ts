/**
 * Postmark webhooks: opens, clicks, bounces and spam complaints. Opens and clicks feed the engagement signals. A hard bounce or a complaint stops email to that person
 * at once, and complaints count toward the agent's sending health (auto-pause above 0.1%).
 * Protect with Basic auth in the webhook URL: https://user:pass@app.keyline.ca/api/webhooks/email
 */
import { getPool } from '@keyline/db';
import { timingSafeEqual } from 'node:crypto';

function authorized(req: Request): boolean {
  const want = process.env.EMAIL_WEBHOOK_BASIC;            // "user:pass"
  const got = req.headers.get('authorization')?.replace(/^Basic /, '') ?? '';
  if (!want) return false;
  const a = Buffer.from(Buffer.from(want).toString('base64')), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!authorized(req)) return new Response('unauthorized', { status: 401 });
  const e = (await req.json().catch(() => ({}))) as { RecordType?: string; Type?: string; MessageID?: string; ReceivedAt?: string; OriginalLink?: string };
  if ((e.RecordType === 'Open' || e.RecordType === 'Click') && e.MessageID) {
    const at = e.ReceivedAt && !Number.isNaN(Date.parse(e.ReceivedAt)) ? new Date(e.ReceivedAt) : new Date();
    await getPool().query('select record_email_engagement($1, $2, $3, $4)', [e.MessageID, e.RecordType === 'Open' ? 'open' : 'click', at, e.OriginalLink ?? null]);
    return new Response('ok');
  }
  const isComplaint = e.RecordType === 'SpamComplaint';
  const isHardBounce = e.RecordType === 'Bounce' && (e.Type === 'HardBounce' || e.Type === 'BadEmailAddress');
  if (!isComplaint && !isHardBounce || !e.MessageID) return new Response('ignored');

  const db = getPool();
  // Webhooks arrive without an org; look the message up by provider id (security definer, 0014).
  const r = await db.query<{ org_id: string; contact_id: string; user_id: string | null }>('select * from message_by_provider_id($1)', [e.MessageID]);
  const m = r.rows[0];
  if (!m) return new Response('unknown message');
  const client = await db.connect();
  try {
    await client.query('begin');
    await client.query("select set_config('app.org_id', $1, true)", [m.org_id]);
    await client.query(
      `insert into consent_withdrawals (org_id, contact_id, channel, requested_at, effective_by, applied_at, source)
       values ($1, $2, 'email', now(), current_date, now(), $3)`, [m.org_id, m.contact_id, isComplaint ? 'spam_complaint' : 'hard_bounce']);
    if (m.user_id) {
      await client.query(
        `insert into sending_health (org_id, user_id, complaints_7d, hard_bounces_7d) values ($1, $2, $3, $4)
         on conflict (org_id, user_id) do update set complaints_7d = sending_health.complaints_7d + $3,
           hard_bounces_7d = sending_health.hard_bounces_7d + $4, updated_at = now()`,
        [m.org_id, m.user_id, isComplaint ? 1 : 0, isHardBounce ? 1 : 0]);
    }
    await client.query('commit');
  } catch (err) { await client.query('rollback'); throw err; } finally { client.release(); }
  return new Response('ok');
}
