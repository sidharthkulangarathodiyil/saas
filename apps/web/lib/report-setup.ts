import { withOrg } from '@keyline/db';
import type { Actor } from '@keyline/core';

/** Counts are scoped to the agent's book, and are not permission to email a client. */
export async function readReportSetup(actor: Actor) {
  const agent = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  return withOrg(actor.orgId, async tx => (await tx.query<{
    clients: number; linked: number; matching: number; review: number; estimates: number; sent: number;
  }>(`with book as (
      select c.id, c.org_id,
        (select q.status from home_resolution_queue q where q.contact_id = c.id and q.org_id = c.org_id
          order by q.created_at desc, q.id desc limit 1) as match_status,
        exists(select 1 from ownerships o where o.contact_id=c.id and o.org_id=c.org_id and o.ended_at is null) as linked,
        exists(select 1 from ownerships o join valuations v on v.property_id=o.property_id
          where o.contact_id=c.id and o.org_id=c.org_id and o.ended_at is null) as has_estimate,
        exists(select 1 from reports_sent r where r.contact_id=c.id and r.org_id=c.org_id
          and r.kind='home' and r.message_id is not null) as received_report
      from contacts c where c.assigned_user_id=$1 and c.status='active' and c.merged_into is null
    )
    select count(*)::int as clients,
      count(*) filter (where linked)::int as linked,
      count(*) filter (where match_status='pending')::int as matching,
      count(*) filter (where match_status in ('needs_review','not_found','failed')
        or (not linked and match_status is distinct from 'pending'))::int as review,
      count(*) filter (where has_estimate and match_status is distinct from 'pending'
        and coalesce(match_status,'done') not in ('needs_review','not_found','failed'))::int as estimates,
      count(*) filter (where received_report)::int as sent
    from book`,[agent])).rows[0]!);
}
