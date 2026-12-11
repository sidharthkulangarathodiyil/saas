/** Home matching progress for the signed-in agent's clients (polled by /people/matching every 3s while it runs). */
import { withOrg, reportCandidateJoins, reportMatchState, verifiedReportMatch, usableReportEstimate } from '@keyline/db';
import { isContactUuid } from '@/lib/contact-access';
import { getActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const a = await getActor();
  if (!a) return Response.json({}, { status: 401 });
  const rawFocus = new URL(req.url).searchParams.get('focus');
  const focus = isContactUuid(rawFocus) ? rawFocus : null;
  const book = a.role === 'assistant' && a.worksForUserId ? a.worksForUserId : a.userId;
  const { rows, totals } = await withOrg(a.orgId, async (tx) => {
  const totals = (await tx.query<{ total: number; matched: number; searching: number; help: number; noAddress: number }>(
    `select count(*)::int as total, count(*) filter (where state='matched')::int as matched,
       count(*) filter (where state='searching')::int as searching, count(*) filter (where state='help')::int as help,
       count(*) filter (where state='no_address')::int as "noAddress"
       from (select ${reportMatchState} as state from contacts c ${reportCandidateJoins}
              where c.assigned_user_id=$1 and c.status='active' and c.merged_into is null) states`, [book])).rows[0]!;
  const rows = (await tx.query<{ id: string; name: string; state: string; address: string | null; property_id: string | null; queue_id: string | null; can_add: boolean; bought: string | null; price: string | null; value: string | null }>(
    `select c.id, concat_ws(' ', c.first_name, c.last_name) as name,
            ${reportMatchState} as state,
            p.address_line || coalesce(' Unit ' || p.unit,'') || ', ' || p.city as address,
            case when report_home.active_home_count=1 and match_job.status in ('done','needs_review')
              and match_job.result->>'propertyId'=p.id::text then p.id::text end as property_id,
            match_job.id::text as queue_id,
            p.id is null and match_job.status is distinct from 'pending' as can_add,
            case when ${verifiedReportMatch} and report_home.closing_date_source = 'agent_provided' then report_home.closing_date::text end as bought,
            case when ${verifiedReportMatch} and report_home.purchase_price_source = 'agent_provided' then report_home.purchase_price end as price,
            case when ${verifiedReportMatch} and ${usableReportEstimate} then report_value.mid end as value
     from contacts c ${reportCandidateJoins}
     where c.assigned_user_id = $1 and c.status = 'active' and c.merged_into is null
     order by (c.id = $2::uuid) desc nulls last, case when match_job.status in ('needs_review','not_found','failed') then 0 when match_job.status = 'pending' then 1 else 2 end, c.created_at desc, c.id desc limit 300`, [book,focus])).rows;
    return { rows, totals };
  });
  return Response.json({ ...totals,
    rows: rows.map((r) => ({ ...r, price: r.price ? Number(r.price) : null, value: r.value ? Number(r.value) : null })) });
}
