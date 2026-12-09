import { adminDb, money, PRICE_CENTS, requireStaff } from '@/lib/admin';
import { Shell, Stat } from './ui';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  await requireStaff();
  const { denied } = await searchParams;
  const k = (await adminDb().query<Record<string, string | null>>(`select
    (select count(*) from organizations) as orgs,
    (select count(*) from organizations where suspended_at is not null) as suspended,
    (select count(*) from memberships where keyline_role in ('agent','team_lead')) as agents,
    (select count(*) from contacts where status = 'active') as people,
    (select count(*) from homeowner_accounts where status = 'approved') as homeowners,
    (select count(*) from homeowner_accounts where status = 'pending') as pending_homeowners,
    (select count(*) from messages where direction = 'outbound' and channel = 'email' and created_at > now() - interval '24 hours') as emails_24h,
    (select count(*) from consent_withdrawals where source = 'spam_complaint' and requested_at > now() - interval '7 days') as complaints_7d,
    (select count(*) from messages where direction = 'outbound' and channel = 'email' and created_at > now() - interval '7 days') as emails_7d,
    (select count(*) from sending_health where state = 'paused') as paused_senders,
    (select count(*) from subscriptions where payment_failed_at is not null) as payment_failed,
    (select count(*) from home_resolution_queue where status = 'pending') as queue_pending,
    (select count(*) from home_resolution_queue where status = 'failed') as queue_failed,
    (select max(last_run_at) from feed_sync_state) as feed_last_run,
    (select count(*) from error_groups where resolved_at is null and last_seen > now() - interval '24 hours') as errors_24h,
    (select coalesce(sum(failures), 0) from api_usage_daily where day = current_date) as api_failures,
    (select count(*) from feed_sync_state where last_error is not null) as feed_errors,
    (select json_object_agg(plan, n) from (select plan::text, sum(case when plan = 'team' then seats else 1 end) as n from subscriptions where status in ('active','trialing') group by plan) x)::text as plans`)).rows[0]!;
  const plans = JSON.parse(k.plans ?? '{}') as Record<string, number>;
  const mrr = Object.entries(plans).reduce((s, [p, n]) => s + (PRICE_CENTS[p] ?? 0) * Number(n), 0);
  const rate = Number(k.emails_7d) ? (Number(k.complaints_7d) / Number(k.emails_7d)) * 100 : 0;
  const feedAgeMin = k.feed_last_run ? Math.round((Date.now() - new Date(k.feed_last_run).getTime()) / 60000) : null;
  const alerts: [string, string][] = [];
  if (rate > 0.1) alerts.push([`Spam reports at ${rate.toFixed(2)}% this week`, '/admin/orgs?sort=complaints']);
  if (Number(k.feed_errors)) alerts.push([`${k.feed_errors} data feed has an error`, '/admin/feeds']);
  if (feedAgeMin !== null && feedAgeMin > 45) alerts.push([`Feed hasn't synced for ${feedAgeMin} minutes`, '/admin/feeds']);
  if (Number(k.errors_24h)) alerts.push([`${k.errors_24h} error types happened in the last 24 hours`, '/admin/errors']);
  if (Number(k.api_failures) > 10) alerts.push([`${k.api_failures} outside API calls failed today`, '/admin/apis']);
  if (Number(k.queue_failed)) alerts.push([`${k.queue_failed} homes failed to resolve`, '/admin/jobs']);
  if (Number(k.paused_senders)) alerts.push([`${k.paused_senders} agents' email is paused`, '/admin/orgs?filter=paused']);
  if (Number(k.payment_failed)) alerts.push([`${k.payment_failed} accounts have a failed payment`, '/admin/orgs?filter=failed']);

  return (
    <Shell title="Overview" sub={alerts.length ? `${alerts.length} things need attention.` : 'Everything looks healthy.'}>
      {denied ? <p role="alert" className="text-destructive">Your staff role can't do that.</p> : null}
      {alerts.length ? (
        <Card className="grid gap-1 p-3">{alerts.map(([t, h]) => (
          <a key={t} href={h} className="flex items-center gap-3 rounded-md px-3 py-2.5 hover:bg-secondary"><Badge tone="danger">!</Badge>{t}<span className="ml-auto text-muted-foreground">→</span></a>))}
        </Card>) : null}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Monthly revenue (est.)" value={money(mrr)} note="Active plans, before tax" tone="success" />
        <Stat label="Accounts" value={k.orgs} note={`${k.suspended} suspended`} />
        <Stat label="Agents" value={k.agents} />
        <Stat label="People in books" value={Number(k.people).toLocaleString('en-CA')} />
        <Stat label="Homeowners signed in" value={k.homeowners} note={`${k.pending_homeowners} waiting for approval`} />
        <Stat label="Emails, last 24h" value={Number(k.emails_24h).toLocaleString('en-CA')} />
        <Stat label="Spam reports, 7 days" value={`${rate.toFixed(2)}%`} note="Pause at 0.10%" tone={rate > 0.1 ? 'danger' : rate > 0.05 ? 'warning' : 'success'} />
        <Stat label="Feed last synced" value={feedAgeMin === null ? 'Never' : `${feedAgeMin} min ago`} tone={feedAgeMin === null || feedAgeMin > 45 ? 'warning' : undefined} />
      </div>
    </Shell>
  );
}
