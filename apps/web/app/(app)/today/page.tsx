import type { SentReport } from '@/components/keyline/report-history';
import { ReportWorkspace } from '@/components/keyline/report-workspace';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function TodayPage() {
  const actor = await requireActor();
  const agent = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const { stats, pending, handle, recent, reports } = await withOrg(actor.orgId, async tx => {
    const stats = (await tx.query<{ pending: number }>(`select count(*)::int as pending
      from homeowner_accounts where agent_user_id = $1 and status = 'pending'`, [agent])).rows[0]!;
    const pending = (await tx.query<{ id: string; name: string; since: string }>(`select h.id::text,
      coalesce(nullif(trim(concat_ws(' ',c.first_name,c.last_name)),''),'Homeowner') as name,
      to_char(h.created_at at time zone 'America/Toronto','YYYY-MM-DD') as since
      from homeowner_accounts h join contacts c on c.id = h.contact_id and c.org_id = h.org_id
      where h.agent_user_id = $1 and h.status = 'pending'
      order by h.created_at asc,h.id asc limit 3`,[agent])).rows;
    const handle = (await tx.query<{ handle: string | null }>(`select handle::text
      from memberships where org_id = $1 and user_id = $2 and keyline_role in ('agent','team_lead')`,[actor.orgId,agent])).rows[0]?.handle;
    const recent = (await tx.query<{ day: string; count: number; opened: number }>(`select
      to_char(r.sent_at at time zone 'America/Toronto', 'YYYY-MM-DD') as day, count(*)::int as count,
      count(*) filter (where m.opened_at is not null)::int as opened
      from reports_sent r join contacts c on c.id = r.contact_id
      join messages m on m.id = r.message_id and m.org_id = c.org_id and m.contact_id = c.id
      where c.assigned_user_id = $1 and r.kind = 'home' and r.message_id is not null
        and r.sent_at >= (((now() at time zone 'America/Toronto')::date - 29)::timestamp at time zone 'America/Toronto')
      group by 1 order by 1 desc`, [agent])).rows;
    const reports = (await tx.query<SentReport>(`with ledger as (
      select r.id::text, c.id::text as "contactId",
        coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), 'Unnamed homeowner') as name,
        to_char(r.sent_at at time zone 'America/Toronto', 'YYYY-MM-DD') as "sentOn",
        (m.opened_at is not null) as opened, r.sent_at,
        row_number() over (partition by (r.sent_at at time zone 'America/Toronto')::date order by r.sent_at desc, r.id desc) as day_row
      from reports_sent r join contacts c on c.id = r.contact_id
      join messages m on m.id = r.message_id and m.org_id = c.org_id and m.contact_id = c.id
      where c.assigned_user_id = $1 and r.kind = 'home'
        and r.sent_at >= (((now() at time zone 'America/Toronto')::date - 29)::timestamp at time zone 'America/Toronto')
      )
      select id, "contactId", name, "sentOn", opened from ledger
      where day_row <= 20 order by sent_at desc, id desc`, [agent])).rows;
    return { stats, pending, handle, recent, reports };
  });

  const asOf = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  let signupUrl: string | undefined;
  if (handle && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(handle) && process.env.APP_BASE_URL) {
    try {
      const base = new URL(process.env.APP_BASE_URL);
      if (base.protocol === 'https:' || base.protocol === 'http:') signupUrl = new URL('/' + encodeURIComponent(handle), base.origin).href;
    } catch { /* No configured public URL: show the setup link instead. */ }
  }
  return <ReportWorkspace stats={stats} pending={pending} signupUrl={signupUrl} recent={recent} reports={reports} asOf={asOf}/>;
}
