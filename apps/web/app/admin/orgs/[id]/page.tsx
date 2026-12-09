import { notFound } from 'next/navigation';
import { adminDb, audit, requireStaff } from '@/lib/admin';
import { Shell, Stat, Table } from '../../ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { suspendOrg, unsuspendOrg, setSending, setLimits, saveNote } from './actions';

export const dynamic = 'force-dynamic';

export default async function OrgDetail({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = adminDb();
  const o = (await db.query<{ name: string; brokerage_name: string | null; province: string; mailing_address: string; plan: string; suspended_at: string | null; suspended_reason: string | null; staff_note: string | null; created: string }>(
    `select name, brokerage_name, province, mailing_address, plan::text, suspended_at::text, suspended_reason, staff_note, created_at::date::text as created from organizations where id = $1`, [id])).rows[0];
  if (!o) notFound();
  await audit(s, 'org.viewed', id); // viewing tenant data is logged too
  const [members, sub, stats, recent] = await Promise.all([
    db.query<{ user_id: string; name: string; email: string; role: string; handle: string | null; state: string | null; complaints: number | null; delivered: number | null; people: string }>(
      `select m.user_id, coalesce(u.full_name, u.email) as name, u.email, m.keyline_role::text as role, m.handle, h.state::text, h.complaints_7d as complaints, h.delivered_7d as delivered,
              (select count(*) from contacts c where c.assigned_user_id = m.user_id and c.status = 'active') as people
       from memberships m join users u on u.id = m.user_id left join sending_health h on h.org_id = m.org_id and h.user_id = m.user_id
       where m.org_id = $1 order by m.keyline_role`, [id]),
    db.query<{ status: string; home_limit: number; seats: number; current_period_end: string | null; payment_failed_at: string | null; trial_ends_at: string | null; stripe_customer_id: string | null }>(
      `select status, home_limit, seats, current_period_end::date::text, payment_failed_at::date::text, trial_ends_at::date::text, stripe_customer_id from subscriptions where org_id = $1`, [id]),
    db.query<{ people: string; homes: string; emails_30d: string; unsubs_30d: string; complaints_30d: string; queue_failed: string }>(
      `select (select count(*) from contacts where org_id = $1 and status = 'active') as people,
              (select count(*) from ownerships where org_id = $1 and ended_at is null) as homes,
              (select count(*) from messages where org_id = $1 and direction = 'outbound' and created_at > now() - interval '30 days') as emails_30d,
              (select count(*) from consent_withdrawals where org_id = $1 and source <> 'spam_complaint' and requested_at > now() - interval '30 days') as unsubs_30d,
              (select count(*) from consent_withdrawals where org_id = $1 and source = 'spam_complaint' and requested_at > now() - interval '30 days') as complaints_30d,
              (select count(*) from home_resolution_queue where org_id = $1 and status = 'failed') as queue_failed`, [id]),
    db.query<{ at: string; action: string; who: string | null }>(
      `select a.occurred_at::text as at, a.action, u.email as who from audit_log a left join users u on u.id = a.actor_user_id where a.org_id = $1 order by a.occurred_at desc limit 15`, [id]),
  ]);
  const sb = sub.rows[0], st = stats.rows[0]!;
  const owner = s.role === 'owner', support = s.role !== 'readonly';
  return (
    <Shell title={o.name} sub={<>{o.brokerage_name} · {o.province} · since {o.created} · <span className="capitalize">{o.plan}</span></>}
      actions={o.suspended_at ? <Badge tone="danger">Suspended: {o.suspended_reason}</Badge> : null}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Stat label="People" value={st.people} /><Stat label="Homes" value={st.homes} /><Stat label="Emails, 30d" value={st.emails_30d} />
        <Stat label="Unsubscribes, 30d" value={st.unsubs_30d} /><Stat label="Spam reports, 30d" value={st.complaints_30d} tone={Number(st.complaints_30d) ? 'warning' : undefined} />
        <Stat label="Failed homes" value={st.queue_failed} tone={Number(st.queue_failed) ? 'danger' : undefined} />
      </div>

      <Table head={['Member', 'Role', 'Web address', 'People', 'Email sending', '']}>
        {members.rows.map((m) => (
          <tr key={m.user_id}>
            <td><div className="font-medium">{m.name}</div><div className="text-[13px] text-muted-foreground">{m.email}</div></td>
            <td className="capitalize">{m.role.replace('_', ' ')}</td>
            <td>{m.handle ? `keyline.ca/${m.handle}` : '—'}</td>
            <td>{m.people}</td>
            <td>{m.state === 'paused' ? <Badge tone="danger">Paused</Badge> : <Badge tone="success">OK</Badge>}
              {m.delivered ? <span className="ml-2 text-[13px] text-muted-foreground">{m.complaints ?? 0}/{m.delivered} reports</span> : null}</td>
            <td>{support && (m.role === 'agent' || m.role === 'team_lead') ? (
              <form action={setSending}><input type="hidden" name="orgId" value={id} /><input type="hidden" name="userId" value={m.user_id} />
                <input type="hidden" name="state" value={m.state === 'paused' ? 'ok' : 'paused'} />
                <Button size="sm" variant={m.state === 'paused' ? 'dark' : 'secondary'}>{m.state === 'paused' ? 'Resume (warm-up)' : 'Pause email'}</Button></form>) : null}</td>
          </tr>))}
      </Table>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Plan and limits</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {sb ? <p className="text-[15px] text-muted-foreground">Stripe: {sb.status} · {sb.seats} seat(s) · renews {sb.current_period_end ?? '—'}{sb.trial_ends_at ? ` · trial to ${sb.trial_ends_at}` : ''}{sb.payment_failed_at ? ` · payment failed ${sb.payment_failed_at}` : ''}</p>
              : <p className="text-[15px] text-muted-foreground">No subscription (free).</p>}
            {sb?.stripe_customer_id ? <a className="text-[15px] text-violet hover:underline" href={`https://dashboard.stripe.com/customers/${sb.stripe_customer_id}`} target="_blank" rel="noreferrer">Open in Stripe →</a> : null}
            {owner && sb ? (
              <form action={setLimits} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="orgId" value={id} />
                <label className="grid gap-1 text-sm font-medium">Home limit<Input name="homeLimit" type="number" defaultValue={sb.home_limit} className="h-12 w-32" /></label>
                <label className="grid gap-1 text-sm font-medium">Add trial days<Input name="trialDays" type="number" min={0} max={90} defaultValue={0} className="h-12 w-28" /></label>
                <Button size="md" variant="dark">Save</Button>
              </form>) : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Staff note</CardTitle></CardHeader>
          <CardContent>
            <form action={saveNote} className="grid gap-3"><input type="hidden" name="orgId" value={id} />
              <Textarea name="note" rows={4} defaultValue={o.staff_note ?? ''} disabled={!support} placeholder="Only Keyline staff see this." />
              {support ? <Button size="md">Save note</Button> : null}</form>
          </CardContent>
        </Card>
      </div>

      <Table head={['When', 'What happened in this account', 'Who']}>
        {recent.rows.map((r, i) => <tr key={i}><td className="text-muted-foreground">{r.at.slice(0, 16)}</td><td>{r.action}</td><td className="text-muted-foreground">{r.who ?? 'system'}</td></tr>)}
      </Table>

      {owner ? (
        <Card className="border border-danger-soft">
          <CardHeader><CardTitle>Danger zone</CardTitle></CardHeader>
          <CardContent>
            {o.suspended_at ? (
              <form action={unsuspendOrg}><input type="hidden" name="orgId" value={id} /><Button variant="dark">Lift suspension</Button></form>
            ) : (
              <form action={suspendOrg} className="flex flex-wrap gap-3"><input type="hidden" name="orgId" value={id} />
                <Input name="reason" required placeholder="Reason (shown in the audit log)" className="h-12 max-w-md" />
                <Button variant="danger">Suspend account</Button></form>)}
            <p className="mt-2 text-[13px] text-muted-foreground">Suspending stops all sending and sign-in for this account. Data is kept.</p>
          </CardContent>
        </Card>) : null}
    </Shell>
  );
}
