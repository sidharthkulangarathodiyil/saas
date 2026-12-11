/**
 * Live preview of the agent's monthly home report, built from one of their own matched clients (or a sample if they
 * have none yet) with the colour/photo/phone/sign-off passed in the query. Returns the email HTML for an iframe.
 */
import { renderHomeReport, reportSections, toISODate } from '@keyline/core';
import { withOrg, loadReportExtras } from '@keyline/db';
import { getActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const a = await getActor();
  if (!a) return new Response('sign in', { status: 401 });
  const q = new URL(req.url).searchParams;
  const today = toISODate(new Date());
  const monthLabel = new Date().toLocaleDateString('en-CA', { month: 'long', timeZone: 'America/Toronto' });
  const html = await withOrg(a.orgId, async (tx) => {
    const ag = (await tx.query<{ name: string; brokerage: string; address: string; email: string; board: boolean; color: string | null; photo: string | null; phone: string | null; sign_off: string | null }>(
      `select coalesce(u.full_name, u.email) as name, o.brokerage_name as brokerage, o.mailing_address as address, u.email,
              org_has_feed($1, 'dla', $2) as board, coalesce(m.email_color, o.brand_color) as color, m.email_photo_url as photo, m.email_phone as phone, m.email_sign_off as sign_off
       from memberships m join users u on u.id = m.user_id join organizations o on o.id = m.org_id where m.org_id = $1 and m.user_id = $2`, [a.orgId, a.userId])).rows[0]!;
    const c = (await tx.query<{ id: string; first_name: string | null; address: string; low: string; mid: string; high: string; comps: number | null; prev: string | null }>(
      `select c.id, c.first_name, p.address_line as address, v.low, v.mid, v.high, (v.inputs->>'compsUsed')::int as comps,
              (select mid from valuations where property_id = p.id and as_of < v.as_of order by as_of desc limit 1) as prev
       from contacts c join ownerships o on o.contact_id = c.id and o.ended_at is null join properties p on p.id = o.property_id
       join lateral (select * from valuations where property_id = p.id order by as_of desc limit 1) v on true
       where c.assigned_user_id = $1 and c.status = 'active' order by (c.id::text = $2) desc, v.as_of desc limit 1`, [a.userId, q.get('contact') ?? ''])).rows[0];
    const brand = { brandColor: q.get('color') ?? ag.color, agentPhotoUrl: q.get('photo') ?? ag.photo, agentPhone: q.get('phone') ?? ag.phone, signOff: q.get('signoff') ?? ag.sign_off };
    const common = { agentName: ag.name, brokerageName: ag.brokerage ?? '', mailingAddress: ag.address, agentEmail: ag.email, areaStory: null,
      portalUrl: '#', unsubscribeUrl: '#', prefsUrl: '#', monthLabel, ...brand };
    if (!c) return renderHomeReport({ ...common, firstName: 'Priya', address: '42 Elmwood Ave N', changePct: 0.006,
      value: { low: 1_479_000, mid: 1_565_500, high: 1_651_000, basis: 'Sample report: based on 6 similar homes sold nearby.' },
      purchase: { price: 1_120_000, year: 2018 }, equityMid: 970_000, insights: ['4 similar homes sold within 1 km recently, the highest at $1,735K.'],
      nearbySold: [{ address: '38 Elmwood Ave N', price: 1_612_000, date: today }] }).html;
    const mid = Number(c.mid);
    return renderHomeReport({ ...common, firstName: c.first_name ?? 'there', address: c.address,
      value: { low: Number(c.low), mid, high: Number(c.high), basis: `Based on ${c.comps ?? 'several'} similar homes sold nearby.` },
      changePct: c.prev ? (mid - Number(c.prev)) / Number(c.prev) : null,
      ...reportSections({ firstName: c.first_name ?? 'there', valueMid: mid, ...(await loadReportExtras(tx, c.id, (await tx.query<{ ok: boolean }>(
        `select org_has_feed($1, 'vow', $2) and exists (select 1 from homeowner_accounts h where h.contact_id = $3 and h.status = 'approved'
           and h.vow_terms_accepted_at is not null and h.vow_terms_accepted_at > now() - interval '90 days') as ok`, [a.orgId, a.userId, c.id])).rows[0]?.ok === true)) }, today) }).html;
  });
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'" } });
}
