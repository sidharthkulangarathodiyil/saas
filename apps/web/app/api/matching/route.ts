/** Home matching progress for the signed-in agent's clients (polled by /people/matching every 3s while it runs). */
import { withOrg } from '@keyline/db';
import { getActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const a = await getActor();
  if (!a) return Response.json({}, { status: 401 });
  const book = a.role === 'assistant' && a.worksForUserId ? a.worksForUserId : a.userId;
  const rows = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string; name: string; state: string; address: string | null; bought: string | null; price: string | null; value: string | null }>(
    `select c.id, concat_ws(' ', c.first_name, c.last_name) as name,
            case when o.id is not null then 'matched' when q.status = 'pending' then 'searching' when q.status in ('needs_review','not_found','failed') then 'help' else 'no_address' end as state,
            coalesce(p.address_line, q.address_line) as address, o.closing_date::text as bought, o.purchase_price as price,
            (select v.mid from valuations v where v.property_id = o.property_id order by v.as_of desc limit 1) as value
     from contacts c
     left join lateral (select * from ownerships o where o.contact_id = c.id and o.ended_at is null order by created_at limit 1) o on true
     left join properties p on p.id = o.property_id
     left join lateral (select * from home_resolution_queue q where q.contact_id = c.id order by created_at desc limit 1) q on true
     where c.assigned_user_id = $1 and c.status = 'active' and c.merged_into is null
     order by (o.id is not null) desc, c.created_at desc limit 300`, [book])).rows);
  const count = (s: string) => rows.filter((r) => r.state === s).length;
  return Response.json({ total: rows.length, matched: count('matched'), searching: count('searching'), help: count('help'), noAddress: count('no_address'),
    rows: rows.map((r) => ({ ...r, price: r.price ? Number(r.price) : null, value: r.value ? Number(r.value) : null })) });
}
