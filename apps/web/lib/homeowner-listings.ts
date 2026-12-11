import type { Homeowner } from './homeowner';

/** Call from the homeowner's tenant transaction. $1–$4 are supplied by homeownerListingParams. */
export const homeownerListingScope = `with listing_scope as (
  select org.is_demo, (select w.listing_ids from demo_workspace w where w.org_id = c.org_id and w.id = 1) as demo_ids
  from contacts c join organizations org on org.id = c.org_id
  join homeowner_accounts h on h.org_id = c.org_id and h.contact_id = c.id and h.agent_user_id = c.assigned_user_id
  where c.org_id = $1 and c.id = $2 and h.user_id = $3 and h.agent_user_id = $4
    and c.status = 'active' and c.merged_into is null and org.suspended_at is null
    and h.status = 'approved' and h.vow_terms_accepted_at between now() - interval '90 days' and now()
    and (org.is_demo or (org_has_feed(c.org_id, 'vow', h.agent_user_id) and exists (
      select 1 from board_agreements b where b.org_id = c.org_id and b.feed = 'vow' and b.status = 'approved'
        and lower(b.board) in ('proptx', 'trreb') and (b.expires_at is null or b.expires_at >= current_date)
        and (b.scope = 'brokerage' or b.user_id = h.agent_user_id)
    )))
)`;

export const homeownerVisibleListing = `l.feed = 'vow' and l.transaction_type = 'sale'
  and case when scope.is_demo then l.board = 'DEMO' and l.id = any(scope.demo_ids)
           else l.board = 'TRREB' and coalesce(l.raw->>'demo', 'false') = 'false' end`;

export function homeownerListingParams(h: Homeowner) {
  return [h.orgId, h.contactId, h.userId, h.agentUserId];
}
