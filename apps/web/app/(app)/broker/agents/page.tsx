import { withOrg } from '@keyline/db';
import { buttonVariants } from '@/components/ui/button';
import { requireBroker, S, BrokerNav } from '@/lib/broker';

export default async function BrokerAgents() {
  const a = await requireBroker('brokerage.seats');
  const rows = await withOrg(a.orgId, async (tx) => (await tx.query<{ name: string; office: string | null; role: string; data: string | null; homes: string; last: string | null }>(
    `select coalesce(u.full_name, u.email) as name, o.name as office, m.keyline_role::text as role,
            (select status::text from board_agreements b where b.user_id = m.user_id order by updated_at desc limit 1) as data,
            (select count(*) from contacts c where c.assigned_user_id = m.user_id and c.status = 'active') as homes,
            (select max(s."updatedAt")::date::text from auth_session s where s."userId" = m.user_id::text) as last
     from memberships m join users u on u.id = m.user_id left join offices o on o.id = m.office_id
     where m.org_id = $1 order by u.full_name`, [a.orgId])).rows);
  const label: Record<string, string> = { approved: 'Connected', waiting_broker: 'Waiting for you', declined: 'Declined', expired: 'Expired', not_started: 'Not started' };
  return (
    <main className={S.main}>
      <BrokerNav />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className={S.h1}>Agents</h1><p className={S.sub}>{rows.length} people</p></div>
        <a href="/me/team" className={buttonVariants({ variant: 'primary' })}>Invite agents</a>
      </header>
      <section className={S.card}>
        <table className="w-full border-collapse">
          <thead><tr>{['Agent', 'Office', 'Role', 'Board data', 'People', 'Last active'].map((h) => <th key={h} className={S.th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td className={S.td}>{r.name}</td><td className={S.td}>{r.office ?? '—'}</td><td className={S.td}>{r.role.replace('_', ' ')}</td>
            <td className={S.td}>{label[r.data ?? 'not_started'] ?? r.data}</td><td className={S.td}>{r.homes}</td><td className={S.td}>{r.last ?? '—'}</td></tr>)}</tbody>
        </table>
      </section>
    </main>
  );
}
