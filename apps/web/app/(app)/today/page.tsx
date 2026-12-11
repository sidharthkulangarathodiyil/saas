import { ReportWorkspace } from '@/components/keyline/report-workspace';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function TodayPage() {
  const actor = await requireActor();
  const agent = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const stats = await withOrg(actor.orgId, async tx => (await tx.query<{
    sent: number; latest: string | null; pending: number; contacts: number;
  }>(`select
    (select count(*)::int from reports_sent r join contacts c on c.id = r.contact_id
      where c.assigned_user_id = $1 and r.kind = 'home' and r.message_id is not null
        and r.sent_at >= now() - interval '30 days') as sent,
    (select max(r.sent_at)::text from reports_sent r join contacts c on c.id = r.contact_id
      where c.assigned_user_id = $1 and r.kind = 'home' and r.message_id is not null) as latest,
    (select count(*)::int from homeowner_accounts where agent_user_id = $1 and status = 'pending') as pending,
    (select count(*)::int from contacts where assigned_user_id = $1 and status = 'active' and merged_into is null) as contacts`,
    [agent])).rows[0]!);
  const last = stats.latest ? new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: 'America/Toronto' }).format(new Date(stats.latest)) : null;

  return <ReportWorkspace stats={stats} last={last}/>;
}
