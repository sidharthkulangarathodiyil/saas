/**
 * Live preview of the agent's monthly home report, built from one of their own matched clients (or a sample if they
 * have none yet) with the colour/photo/phone/sign-off passed in the query. Returns the email HTML for an iframe.
 */
import { renderHomeReport, reportSections, toISODate } from '@keyline/core';
import { withOrg, loadReportExtras, reportCandidateJoins, verifiedReportMatch, usableReportEstimate } from '@keyline/db';
import { getActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const a = await getActor();
  if (!a) return new Response('sign in', { status: 401 });
  const q = new URL(req.url).searchParams;
  const target = q.get('contact') || null;
  const book = a.role === 'assistant' && a.worksForUserId ? a.worksForUserId : a.userId;
  const today = toISODate(new Date());
  const monthLabel = new Date().toLocaleDateString('en-CA', { month: 'long', timeZone: 'America/Toronto' });
  const html = await withOrg(a.orgId, async (tx) => {
    const ag = (await tx.query<{ name: string; brokerage: string; address: string; email: string; color: string | null; photo: string | null; phone: string | null; sign_off: string | null }>(
      `select coalesce(u.full_name, u.email) as name, o.brokerage_name as brokerage, o.mailing_address as address, u.email,
              coalesce(m.email_color, o.brand_color) as color, m.email_photo_url as photo, m.email_phone as phone, m.email_sign_off as sign_off
       from memberships m join users u on u.id = m.user_id join organizations o on o.id = m.org_id where m.org_id = $1 and m.user_id = $2`, [a.orgId, book])).rows[0];
    if (!ag) return null;
    const c = q.get('sample') === 'yes' && !target ? undefined : (await tx.query<{ id: string; property_id: string; first_name: string | null; address: string; low: string; mid: string; high: string; as_of: string; comps: string | null; prev: string | null }>(
      `select c.id, p.id as property_id, c.first_name, p.address_line || coalesce(' Unit ' || p.unit, '') as address,
              report_value.low, report_value.mid, report_value.high, report_value.as_of::text, report_value.inputs->>'compsUsed' as comps,
              (select mid from valuations where property_id = p.id and as_of between report_value.as_of - 60 and report_value.as_of - 20
                order by as_of desc, created_at desc, id desc limit 1) as prev
       from contacts c ${reportCandidateJoins}
       where c.org_id = $1 and c.assigned_user_id = $2 and c.status = 'active' and c.merged_into is null
         and ($3::text is null or c.id::text = $3)
         and ${verifiedReportMatch} and ${usableReportEstimate}
       order by report_value.as_of desc, c.id limit 1`, [a.orgId, book, target])).rows[0];
    const brand = { brandColor: q.get('color') ?? ag.color, agentPhotoUrl: q.get('photo') ?? ag.photo, agentPhone: q.get('phone') ?? ag.phone, signOff: q.get('signoff') ?? ag.sign_off };
    const common = { agentName: ag.name, brokerageName: ag.brokerage ?? '', mailingAddress: ag.address, agentEmail: ag.email, areaStory: null,
      portalUrl: '#', unsubscribeUrl: '#', prefsUrl: '#', monthLabel, ...brand };
    if (!c && target) return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Preview unavailable</title><p>This report isn’t ready to preview. Go back to Home reports and check the client’s status.</p></html>';
    if (!c) return renderHomeReport({ ...common, firstName: 'Priya', address: '42 Elmwood Ave N', changePct: 0.006,
      value: { low: 1_479_000, mid: 1_565_500, high: 1_651_000, basis: 'Sample report: based on 6 similar homes sold nearby.' },
      purchase: { price: 1_120_000, year: 2018 }, equityMid: 970_000, insights: ['4 similar homes sold within 1 km recently, the highest at $1,735K.'],
      nearbySold: [{ address: '38 Elmwood Ave N', price: 1_612_000, date: today }] }).html;
    const mid = Number(c.mid);
    const count = Number(c.comps);
    return renderHomeReport({ ...common, firstName: c.first_name ?? 'there', address: c.address, valuationDate: c.as_of,
      value: { low: Number(c.low), mid, high: Number(c.high), basis: Number.isSafeInteger(count) && count > 0
        ? `Based on ${count} similar ${count === 1 ? 'home' : 'homes'} sold nearby.` : 'Estimated market value.' },
      changePct: c.prev ? (mid - Number(c.prev)) / Number(c.prev) : null,
      ...reportSections({ firstName: c.first_name ?? 'there', valueMid: mid,
        ...(await loadReportExtras(tx, c.id, { orgId: a.orgId, propertyId: c.property_id, canSeeBoard: true })) }, today) }).html;
  });
  if (html === null) return new Response('sign in', { status: 401 });
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store',
    'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'" } });
}
