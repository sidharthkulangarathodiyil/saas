import type { Tx } from '@keyline/db';

export interface LogRow { at: string; agent: string | null; what: string; person: string | null; detail: string | null }

/** Every message, opt-out and permission change, newest first. Kept as long as the org exists (3 years minimum). */
export async function complianceLog(tx: Tx, kind: string, limit: number): Promise<LogRow[]> {
  const k = ['all', 'email', 'sms', 'unsubscribe', 'spam', 'call'].includes(kind) ? kind : 'all';
  return (await tx.query<LogRow>(
    `select * from (
       select m.created_at::text as at, (select full_name from users where id = m.user_id) as agent,
              case m.direction when 'inbound' then 'Reply (' || m.channel || ')' else 'Sent ' || m.channel end as what,
              nullif(trim(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'')), '') as person, m.body as detail,
              case when m.channel = 'email' then 'email' when m.channel = 'sms' then 'sms' when m.channel = 'call' then 'call' else 'other' end as k
       from messages m left join contacts c on c.id = m.contact_id
       union all
       select w.requested_at::text, null, case w.source when 'spam_complaint' then 'Spam report' when 'hard_bounce' then 'Email bounced' else 'Unsubscribed (' || w.channel || ')' end,
              nullif(trim(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'')), ''), 'via ' || w.source,
              case w.source when 'spam_complaint' then 'spam' else 'unsubscribe' end
       from consent_withdrawals w left join contacts c on c.id = w.contact_id
       union all
       select n.created_at::text, (select full_name from users where id = n.user_id), 'Call: ' || coalesce(n.outcome, 'note'),
              nullif(trim(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'')), ''), n.body, 'call'
       from contact_notes n left join contacts c on c.id = n.contact_id where n.kind = 'call'
     ) x where $1 = 'all' or x.k = $1 order by at desc limit $2`, [k, limit])).rows;
}
