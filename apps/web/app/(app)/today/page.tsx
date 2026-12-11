import { ReportWorkspace } from '@/components/keyline/report-workspace';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function TodayPage() {
  const actor = await requireActor();
  const agent = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const { stats, recent } = await withOrg(actor.orgId, async tx => {
    const stats = (await tx.query<{
    sent: number; pending: number; contacts: number;
  }>(`select
    (select count(*)::int from reports_sent r join contacts c on c.id = r.contact_id
      where c.assigned_user_id = $1 and r.kind = 'home' and r.message_id is not null
        and r.sent_at >= now() - interval '30 days') as sent,
    (select count(*)::int from homeowner_accounts where agent_user_id = $1 and status = 'pending') as pending,
    (select count(*)::int from contacts where assigned_user_id = $1 and status = 'active' and merged_into is null) as contacts`,
    [agent])).rows[0]!;
    const recent = (await tx.query<{ day: string; count: number }>(`select
      to_char(r.sent_at at time zone 'America/Toronto', 'YYYY-MM-DD') as day, count(*)::int as count
      from reports_sent r join contacts c on c.id = r.contact_id
      where c.assigned_user_id = $1 and r.kind = 'home' and r.message_id is not null
        and r.sent_at >= now() - interval '30 days'
      group by 1 order by 1 desc limit 4`, [agent])).rows;
    return { stats, recent };
  });

  return <ReportWorkspace stats={stats} recent={recent}/>;
}
