/**
 * Monthly reports. For each agent whose emails aren't paused: pick who gets which report (core pickReport,
 * already CASL-checked), render, send through Postmark's broadcast stream with one-click unsubscribe,
 * and record it. reports_sent (contact, period) is unique, so a retry can never send twice.
 * Pace: warm-up cap per agent per run; the rest go next run.
 */
import pg from 'pg';
import { trackApi } from '@keyline/db';
import { reportSections } from '@keyline/core';
import { loadReportExtras } from '@keyline/db';
import { areaStats, cemPermission, pickReport, renderAreaReport, renderHomeReport, type PeriodData, sendingHealth, signUnsubToken, toISODate, warmupCap,
  type AutoSettings, type ConsentEvent, type WithdrawalEvent } from '@keyline/core';

const PER_AGENT_PER_RUN = 500;

interface Agent { org_id: string; user_id: string; full_name: string; email: string; brokerage_name: string; mailing_address: string; handle: string | null;
  color: string | null; photo: string | null; phone: string | null; sign_off: string | null; board: boolean;
  s: AutoSettings; state: string | null; warmup_day: number | null; delivered: number; complaints: number; bounces: number }

export async function runMonthlyReports(db: pg.Pool): Promise<number> {
  const token = process.env.EMAIL_PROVIDER_API_KEY, secret = process.env.AUTH_SECRET, base = process.env.APP_BASE_URL;
  if (!token || !secret || !base) return 0;
  const now = new Date();
  const period = toISODate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  const monthLabel = now.toLocaleString('en-CA', { month: 'long', timeZone: 'America/Toronto' });

  const agents = (await db.query<Agent>(
    `select m.org_id, m.user_id, coalesce(u.full_name, o.name) as full_name, u.email, o.brokerage_name, o.mailing_address, m.handle,
            coalesce(m.email_color, o.brand_color) as color, m.email_photo_url as photo, m.email_phone as phone, m.email_sign_off as sign_off,
            org_has_feed(m.org_id, 'dla', m.user_id) as board,
            json_build_object('ownersHomeReport', a.owners_home_report, 'viewedAreaReport', a.viewed_area_report,
                              'savedSearchAreaReport', a.saved_search_area_report, 'everyMonths', a.every_months) as s,
            h.state::text, h.warmup_day, coalesce(h.delivered_7d,0) as delivered, coalesce(h.complaints_7d,0) as complaints, coalesce(h.hard_bounces_7d,0) as bounces
     from memberships m join users u on u.id = m.user_id join organizations o on o.id = m.org_id
     join auto_report_settings a on a.org_id = m.org_id and a.user_id = m.user_id
     left join sending_health h on h.org_id = m.org_id and h.user_id = m.user_id
     where m.keyline_role in ('agent','team_lead') and o.suspended_at is null
       and not exists (select 1 from subscriptions sb where sb.org_id = m.org_id and sb.payment_failed_at < now() - interval '7 days')
       -- Board data in reports only under a live PropTx agreement for this agent or the whole brokerage.
       and org_has_feed(m.org_id, 'dla', m.user_id)`)).rows;

  let sent = 0;
  for (const ag of agents) {
    const health = sendingHealth({ delivered: ag.delivered, complaints: ag.complaints, hardBounces: ag.bounces });
    if (health.state === 'paused' || ag.state === 'paused') {
      await db.query(`insert into sending_health (org_id, user_id, state, reason) values ($1,$2,'paused',$3)
        on conflict (org_id, user_id) do update set state = 'paused', reason = coalesce(sending_health.reason, $3), updated_at = now()`,
        [ag.org_id, ag.user_id, health.reason ?? 'paused']);
      continue;
    }
    const cap = ag.warmup_day !== null ? warmupCap(ag.warmup_day, PER_AGENT_PER_RUN) : PER_AGENT_PER_RUN;
    const people = (await db.query<{ id: string; first_name: string | null; email: string; created_at: Date; consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null;
      address: string | null; low: string | null; mid: string | null; high: string | null; comps: number | null; prev_mid: string | null; last_at: Date | null; every: number | null; search_area: string | null }>(
      `select c.id, c.first_name, c.email, c.created_at, c.report_every_months as every,
         (select area from saved_searches ss where ss.contact_id = c.id order by created_at desc limit 1) as search_area,
         (select json_agg(json_build_object('basis', basis, 'channel', channel, 'date', basis_date::text, 'contractInEffect', contract_in_effect)) from consents where contact_id = c.id) as consents,
         (select json_agg(json_build_object('channel', channel, 'date', requested_at::date::text)) from consent_withdrawals where contact_id = c.id) as withdrawals,
         p.address_line || coalesce(' Unit ' || p.unit, '') as address, v.low, v.mid, v.high, (v.inputs->>'compsUsed')::int as comps, v2.mid as prev_mid,
         (select max(sent_at) from reports_sent r where r.contact_id = c.id) as last_at
       from contacts c
       left join ownerships o on o.contact_id = c.id and o.ended_at is null
       left join properties p on p.id = o.property_id
       left join lateral (select * from valuations where property_id = p.id order by as_of desc limit 1) v on true
       left join lateral (select mid from valuations where property_id = p.id and as_of < v.as_of order by as_of desc limit 1) v2 on true
       where c.org_id = $1 and c.assigned_user_id = $2 and c.status = 'active' and c.merged_into is null and c.email is not null
         and not exists (select 1 from reports_sent r where r.contact_id = c.id and r.period = $3)
         and not exists (select 1 from home_sold_events hs where hs.contact_id = c.id and hs.next_step is null)
       limit $4`, [ag.org_id, ag.user_id, period, cap])).rows;

    for (const p of people) {
      const canEmail = cemPermission(p.consents ?? [], p.withdrawals ?? [], 'email', toISODate(now)).allowed;
      const settings = p.every ? { ...ag.s, everyMonths: p.every } : ag.s;
      const pick = pickReport({ addedAt: p.created_at.toISOString(), canEmail, ownsHome: !!p.address,
        ...(p.last_at ? { lastReportAt: p.last_at.toISOString() } : {}), ...(p.search_area ? { savedSearchArea: p.search_area } : {}) }, settings, now);
      if (pick.kind === 'none') continue;
      if (pick.kind === 'area') {
        const slotA = await db.query(`insert into reports_sent (org_id, contact_id, kind, area, period) values ($1,$2,'area',$3,$4) on conflict do nothing returning id`,
          [ag.org_id, p.id, pick.area, period]);
        if (!slotA.rowCount) continue;
        const stats = areaStats(await periodData(db, pick.area, 0, 30), await periodData(db, pick.area, 30, 60));
        const unsubA = signUnsubToken({ c: p.id, o: ag.org_id, ch: 'email' }, secret);
        const ae = renderAreaReport({ firstName: p.first_name ?? 'there', area: pick.area, monthLabel, stats, agentName: ag.full_name,
          brokerageName: ag.brokerage_name, mailingAddress: ag.mailing_address, portalUrl: `${base}/${ag.handle ?? ''}`,
          unsubscribeUrl: `${base}/u/${unsubA}`, prefsUrl: `${base}/p/${unsubA}` });
        if (await send(ag, p.id, p.email, ae, unsubA, base, token, db, period)) sent++;
        continue;
      }
      if (!p.address) continue;
      // Reserve the slot first: if two workers race, only one insert wins.
      const slot = await db.query(`insert into reports_sent (org_id, contact_id, kind, period) values ($1,$2,'home',$3) on conflict do nothing returning id`,
        [ag.org_id, p.id, period]);
      if (!slot.rowCount) continue;
      const unsub = signUnsubToken({ c: p.id, o: ag.org_id, ch: 'email' }, secret);
      const mid = p.mid ? Number(p.mid) : null;
      const email = renderHomeReport({
        firstName: p.first_name ?? 'there', agentName: ag.full_name, brokerageName: ag.brokerage_name, mailingAddress: ag.mailing_address, agentEmail: ag.email,
        address: p.address,
        value: p.low && p.mid && p.high ? { low: Number(p.low), mid: Number(p.mid), high: Number(p.high), basis: `Based on ${p.comps ?? 'several'} similar homes sold nearby.` } : null,
        changePct: mid && p.prev_mid ? (mid - Number(p.prev_mid)) / Number(p.prev_mid) : null,
        areaStory: null, portalUrl: `${base}/${ag.handle ?? ''}`, unsubscribeUrl: `${base}/u/${unsub}`, prefsUrl: `${base}/p/${unsub}`, monthLabel,
        brandColor: ag.color, agentPhotoUrl: ag.photo, agentPhone: ag.phone, signOff: ag.sign_off,
        ...reportSections({ firstName: p.first_name ?? 'there', valueMid: mid, ...(await loadReportExtras(db, p.id, await vowAllowed(db, ag, p.id))) }, toISODate(now)),
      });
      if (await send(ag, p.id, p.email, email, unsub, base, token, db, period)) sent++;
    }
  }
  return sent;
}

/**
 * Sold prices are VOW data: they may reach a homeowner only under a live VOW agreement for this agent (or the
 * brokerage) AND when this homeowner registered, accepted the VOW terms and was approved by the agent.
 * Otherwise the email leaves sold prices out (value, purchase gain and equity still go).
 */
async function vowAllowed(db: pg.Pool, ag: Agent, contactId: string): Promise<boolean> {
  const r = await db.query<{ ok: boolean }>(
    `select org_has_feed($1, 'vow', $2) and exists (select 1 from homeowner_accounts h where h.contact_id = $3 and h.status = 'approved'
       and h.vow_terms_accepted_at is not null and h.vow_terms_accepted_at > now() - interval '90 days') as ok`, [ag.org_id, ag.user_id, contactId]);
  return r.rows[0]?.ok === true;
}

/** Area = a postal FSA ("L5G") or a city name. Window in days back from today, sale transactions only. */
async function periodData(db: pg.Pool, area: string, fromDays: number, toDays: number): Promise<PeriodData> {
  const fsa = /^[A-Z]\d[A-Z]$/i.test(area.trim());
  const where = fsa ? `postal_code like upper($1) || '%'` : `lower(city) = lower($1)`;
  const r = (await db.query<{ sold_price: string; list_price: string | null; dom: number | null; sqft: number | null }>(
    `select sold_price, list_price, (closing_date - list_date) as dom, sqft from listings
     where ${where} and transaction_type = 'sale' and status = 'sold' and sold_price > 0
       and closing_date > current_date - $3::int and closing_date <= current_date - $2::int`, [area.trim(), fromDays, toDays])).rows;
  const c = (await db.query<{ active: string; fresh: string; cuts: string }>(
    `select count(*) filter (where status = 'active') as active,
            count(*) filter (where list_date > current_date - $3::int and list_date <= current_date - $2::int) as fresh,
            (select count(*) from feed_listing_events e join listings l2 on l2.id = e.listing_id
              where e.type = 'price_change' and ${where.replace(/postal_code|city/g, (m) => 'l2.' + m)}
                and e.created_at > now() - make_interval(days => $3::int) and e.created_at <= now() - make_interval(days => $2::int)) as cuts
     from listings where ${where} and transaction_type = 'sale'`, [area.trim(), fromDays, toDays])).rows[0]!;
  return {
    sales: r.map((x) => ({ soldPrice: Number(x.sold_price), listPrice: Number(x.list_price ?? x.sold_price), daysOnMarket: x.dom ?? 0, ...(x.sqft ? { sqft: x.sqft } : {}) })),
    activeNow: Number(c.active), newListings: Number(c.fresh), priceCuts: Number(c.cuts),
  };
}

/** Sends one report through Postmark's broadcast stream; frees the month's slot on failure so the next run retries. */
async function send(ag: Agent, contactId: string, to: string, email: { subject: string; html: string; text: string }, unsub: string,
  base: string, token: string, db: pg.Pool, period: string): Promise<boolean> {
  const res = await trackApi('postmark', 'report.send', 1, () => fetch('https://api.postmarkapp.com/email', {
    method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': token },
    body: JSON.stringify({
      From: `"${ag.full_name.replace(/["\\\r\n<>]/g, '')}" <${process.env.REPORT_EMAIL_FROM_LOCAL ?? 'reports'}@${process.env.REPORT_EMAIL_DOMAIN ?? 'mail.keyline.ca'}>`,
      ReplyTo: ag.email, To: to, Subject: email.subject, HtmlBody: email.html, TextBody: email.text,
      MessageStream: process.env.REPORT_EMAIL_STREAM ?? 'broadcast', TrackOpens: true, TrackLinks: 'HtmlOnly',
      Headers: [{ Name: 'List-Unsubscribe', Value: `<${base}/u/${unsub}>` }, { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }],
    }),
  }).then((r) => { if (!r.ok && r.status >= 500) throw new Error(`Postmark HTTP ${r.status}`); return r; }), db);
  const body = (await res.json().catch(() => ({}))) as { MessageID?: string; Message?: string };
  if (!res.ok) {
    await db.query(`delete from reports_sent where org_id = $1 and contact_id = $2 and period = $3`, [ag.org_id, contactId, period]);
    console.error(JSON.stringify({ job: 'monthly-reports', contact: contactId, error: body.Message ?? res.status }));
    return false;
  }
  const msg = await db.query<{ id: string }>(
    `insert into messages (org_id, contact_id, user_id, channel, direction, author, body, provider_message_id, status)
     values ($1,$2,$3,'email','outbound','system',$4,$5,'sent') returning id`, [ag.org_id, contactId, ag.user_id, email.subject, body.MessageID ?? null]);
  await db.query(`update reports_sent set message_id = $1 where org_id = $2 and contact_id = $3 and period = $4`, [msg.rows[0]!.id, ag.org_id, contactId, period]);
  return true;
}
