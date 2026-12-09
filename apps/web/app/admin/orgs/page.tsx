import Link from 'next/link';
import { adminDb, requireStaff } from '@/lib/admin';
import { Shell, Table } from '../ui';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

export const dynamic = 'force-dynamic';

export default async function Orgs({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  await requireStaff();
  const { q = '', filter = '' } = await searchParams;
  const term = `%${q.trim().toLowerCase().replace(/[%_]/g, '')}%`;
  const rows = (await adminDb().query<{ id: string; name: string; brokerage: string | null; plan: string; status: string | null; agents: string; people: string;
    suspended: boolean; paused: string; failed: boolean; created: string }>(
    `select o.id, o.name, o.brokerage_name as brokerage, o.plan::text, s.status, o.suspended_at is not null as suspended,
       (select count(*) from memberships m where m.org_id = o.id) as agents,
       (select count(*) from contacts c where c.org_id = o.id and c.status = 'active') as people,
       (select count(*) from sending_health h where h.org_id = o.id and h.state = 'paused') as paused,
       s.payment_failed_at is not null as failed, o.created_at::date::text as created
     from organizations o left join subscriptions s on s.org_id = o.id
     where ($1 = '%%' or lower(o.name || ' ' || coalesce(o.brokerage_name,'')) like $1
            or exists (select 1 from memberships m join users u on u.id = m.user_id where m.org_id = o.id and lower(u.email) like $1))
       and ($2 = '' or ($2 = 'paused' and exists (select 1 from sending_health h where h.org_id = o.id and h.state = 'paused'))
                    or ($2 = 'failed' and s.payment_failed_at is not null) or ($2 = 'suspended' and o.suspended_at is not null))
     order by o.created_at desc limit 200`, [term, filter])).rows;
  const F = [['', 'All'], ['paused', 'Email paused'], ['failed', 'Payment failed'], ['suspended', 'Suspended']];
  return (
    <Shell title="Accounts" sub={`${rows.length} shown`}>
      <form className="flex flex-wrap gap-3"><Input name="q" defaultValue={q} placeholder="Search name, brokerage or email" aria-label="Search accounts" className="max-w-md" />
        <input type="hidden" name="filter" value={filter} /></form>
      <nav className="flex gap-4 text-[15px] font-medium">{F.map(([v, l]) => <Link key={v} href={`?filter=${v}&q=${encodeURIComponent(q)}`} className={filter === v ? 'text-foreground' : 'text-violet'}>{l}</Link>)}</nav>
      <Table head={['Account', 'Plan', 'Agents', 'People', 'Status', 'Since']}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td><Link href={`/admin/orgs/${r.id}`} className="font-medium hover:underline">{r.name}</Link><div className="text-[13px] text-muted-foreground">{r.brokerage}</div></td>
            <td className="capitalize">{r.plan}</td><td>{r.agents}</td><td>{Number(r.people).toLocaleString('en-CA')}</td>
            <td className="flex flex-wrap gap-1.5">
              {r.suspended ? <Badge tone="danger">Suspended</Badge> : null}
              {Number(r.paused) ? <Badge tone="warning">Email paused</Badge> : null}
              {r.failed ? <Badge tone="danger">Payment failed</Badge> : null}
              {!r.suspended && !Number(r.paused) && !r.failed ? <Badge tone="success">{r.status ?? 'Free'}</Badge> : null}
            </td>
            <td className="text-muted-foreground">{r.created}</td>
          </tr>))}
      </Table>
    </Shell>
  );
}
