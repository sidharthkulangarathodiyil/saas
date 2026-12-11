/**
 * Saved-search alerts: new listings (and price cuts, if asked) matching each search, sent as one email
 * per search at the chosen frequency. Only to people who can legally get email; progress is tracked per search.
 */
import pg from 'pg';
import { trackApi } from '@keyline/db';
import { alertDue, cemPermission, renderListingAlert, signUnsubToken, toISODate, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';

export async function runListingAlerts(db: pg.Pool): Promise<number> {
  const token = process.env.EMAIL_PROVIDER_API_KEY, secret = process.env.AUTH_SECRET, base = process.env.APP_BASE_URL;
  if (!token || !secret || !base) return 0;
  const now = new Date();
  const searches = (await db.query<{ id: string; org_id: string; contact_id: string; area: string; criteria: { type?: string; max?: number | null };
    frequency: 'instant' | 'daily' | 'weekly'; notify_price_cuts: boolean; last_alert_at: Date | null; last_event_id: string;
    first_name: string | null; email: string | null; agent: string; agent_email: string; brokerage: string | null; mailing: string;
    consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null }>(
    `select s.id, s.org_id, s.contact_id, s.area, s.criteria, s.frequency, s.notify_price_cuts, s.last_alert_at, s.last_event_id,
            c.first_name, c.email, coalesce(u.full_name, o.name) as agent, u.email as agent_email, o.brokerage_name as brokerage, o.mailing_address as mailing,
            (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect))
             from consents where contact_id = c.id and org_id = c.org_id) as consents,
            (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text))
             from consent_withdrawals where contact_id = c.id and org_id = c.org_id) as withdrawals
     from saved_searches s join contacts c on c.id = s.contact_id and c.org_id = s.org_id and c.status = 'active'
     join organizations o on o.id = s.org_id join users u on u.id = c.assigned_user_id
     where c.email is not null and c.merged_into is null and not o.is_demo and o.suspended_at is null
       and org_has_feed(s.org_id, 'vow', c.assigned_user_id)
       and exists (select 1 from board_agreements b where b.org_id = s.org_id and b.feed = 'vow' and b.status = 'approved'
         and lower(b.board) in ('proptx', 'trreb') and (b.expires_at is null or b.expires_at >= current_date)
         and (b.scope = 'brokerage' or b.user_id = c.assigned_user_id))
       and exists (select 1 from homeowner_accounts h join users hu on hu.id = h.user_id and hu.email = c.email
         where h.org_id = s.org_id and h.contact_id = c.id and h.agent_user_id = c.assigned_user_id
         and h.status = 'approved' and h.vow_terms_accepted_at between now() - interval '90 days' and now())
       and not exists (select 1 from subscriptions sb where sb.org_id = s.org_id and sb.payment_failed_at < now() - interval '7 days')`)).rows;
  let sent = 0;
  for (const s of searches) {
    if (!alertDue(s.frequency, s.last_alert_at, now)) continue;
    if (!cemPermission(s.consents ?? [], s.withdrawals ?? [], 'email', toISODate(now)).allowed) continue;
    const fsa = /^[A-Z]\d[A-Z]$/i.test(s.area.trim());
    const hits = (await db.query<{ event_id: string; id: string; type: string; list_price: string; street_number: string; street_name: string; unit: string | null; city: string; property_type: string | null; beds: number | null }>(
      `select e.id as event_id, l.id, e.type, l.list_price, l.street_number, l.street_name, l.unit, l.city, l.property_type::text, l.beds
       from feed_listing_events e join listings l on l.id = e.listing_id
       where e.id > $1 and l.status = 'active' and l.transaction_type = 'sale' and l.list_price > 0
         and l.feed = 'vow' and l.board = 'TRREB' and coalesce(l.raw->>'demo', 'false') = 'false'
         and (e.type in ('listed','relisted') or ($2 and e.type = 'price_change'))
         and ${fsa ? `l.postal_code like upper($3) || '%'` : `lower(l.city) = lower($3)`}
         and ($4 = '' or l.property_type::text = $4) and ($5::numeric is null or l.list_price <= $5::numeric)
       order by e.id limit 200`, [s.last_event_id, s.notify_price_cuts, s.area.trim(), s.criteria.type ?? '', s.criteria.max ?? null])).rows;
    if (!hits.length) continue;
    const maxEvent = hits[hits.length - 1]!.event_id;
    const unsub = signUnsubToken({ c: s.contact_id, o: s.org_id, ch: 'email' }, secret);
    const homes = [...new Map(hits.map((h) => [h.id, h])).values()].map((h) => ({
      url: `${base}/home/listing/${h.id}`, price: Number(h.list_price), priceCut: h.type === 'price_change',
      address: `${h.unit ? h.unit + '-' : ''}${h.street_number} ${h.street_name}, ${h.city}`,
      facts: [h.beds && `${h.beds} bd`, h.property_type?.replace('_apt', '')].filter(Boolean).join(' · '),
    }));
    const e = renderListingAlert({ firstName: s.first_name ?? 'there', area: s.area, homes, moreUrl: `${base}/home/search?area=${encodeURIComponent(s.area)}`,
      agentName: s.agent, brokerageName: s.brokerage ?? '', mailingAddress: s.mailing, unsubscribeUrl: `${base}/u/${unsub}`, prefsUrl: `${base}/p/${unsub}` });
    // Advance first (at-most-once): a crash after this never double-sends an alert.
    const claim = await db.query(`update saved_searches set last_event_id = $2, last_alert_at = now() where id = $1 and last_event_id = $3`, [s.id, maxEvent, s.last_event_id]);
    if (!claim.rowCount) continue;
    const res = await trackApi('postmark', 'alert.send', 1, () => fetch('https://api.postmarkapp.com/email', {
      method: 'POST', signal: AbortSignal.timeout(20_000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': token },
      body: JSON.stringify({
        From: `"${s.agent.replace(/["\\\r\n<>]/g, '')}" <${process.env.REPORT_EMAIL_FROM_LOCAL ?? 'reports'}@${process.env.REPORT_EMAIL_DOMAIN ?? 'mail.keyline.ca'}>`,
        ReplyTo: s.agent_email, To: s.email, Subject: e.subject, HtmlBody: e.html, TextBody: e.text, MessageStream: process.env.REPORT_EMAIL_STREAM ?? 'broadcast', TrackOpens: true, TrackLinks: 'HtmlOnly',
        Headers: [{ Name: 'List-Unsubscribe', Value: `<${base}/u/${unsub}>` }, { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }],
      }),
    }).then((r) => { if (!r.ok && r.status >= 500) throw new Error(`Postmark HTTP ${r.status}`); return r; }), db);
    const body = (await res.json().catch(() => ({}))) as { MessageID?: string; Message?: string };
    if (!res.ok) { console.error(JSON.stringify({ job: 'listing-alerts', search: s.id, error: body.Message ?? res.status })); continue; }
    await db.query(`insert into messages (org_id, contact_id, channel, direction, author, body, provider_message_id, status) values ($1,$2,'email','outbound','system',$3,$4,'sent')`,
      [s.org_id, s.contact_id, e.subject, body.MessageID ?? null]);
    sent++;
  }
  return sent;
}
