import type { ContactBookScope } from '@keyline/core';
import type { Tx } from '@keyline/db';
import { PAGE_SIZE, type ActivityRow } from './activity-page';

export async function activityRows(tx: Tx, orgId: string, book: Exclude<ContactBookScope, { kind: 'none' }>, after: string | null) {
  return (await tx.query<ActivityRow>(
    `with watermark as (
       select greatest(
         coalesce((select max(activity_seq) from events where org_id = $1 and activity_seq is not null), 0),
         coalesce((select max(activity_seq) from messages where org_id = $1 and activity_seq is not null), 0)
       ) as head
     ), page as (
       select x.id, x.contact_id, concat_ws(' ', c.first_name, c.last_name) as name, x.type, x.at, x.seq
       from (
         select 'e' || e.id as id, e.contact_id, e.type, e.occurred_at as at, e.activity_seq as seq
         from events e where e.org_id = $1 and e.type in ('email_open','email_click','portal_view','portal_signup')
           and ${after === null ? "e.occurred_at > now() - interval '7 days'" : 'e.activity_seq > $2::bigint'}
         union all
         select 'm' || m.id, m.contact_id, 'reply', m.created_at, m.activity_seq
         from messages m where m.org_id = $1 and m.direction = 'inbound'
           and ${after === null ? "m.created_at > now() - interval '7 days' and $2::bigint is null" : 'm.activity_seq > $2::bigint'}
       ) x join contacts c on c.org_id = $1 and c.id = x.contact_id
       where c.status <> 'deleted' and c.merged_into is null
         and ($3 = 'org'
           or ($3 = 'book' and c.assigned_user_id = $4::uuid)
           or ($3 = 'office' and exists (select 1 from memberships m
               where m.org_id = c.org_id and m.user_id = c.assigned_user_id and m.office_id = $4::uuid)))
       order by ${after === null ? 'x.at desc, x.id desc' : 'x.seq asc'}
       limit $5
     )
     select page.*, watermark.head from watermark left join page on true
     order by ${after === null ? 'page.at desc, page.id desc' : 'page.seq asc'}`,
    [orgId, after, book.kind, book.kind === 'book' ? book.ownerUserId : book.kind === 'office' ? book.officeId : null, PAGE_SIZE + (after === null ? 0 : 1)],
  )).rows;
}
