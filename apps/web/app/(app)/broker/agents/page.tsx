import { withOrg } from '@keyline/db';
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
    <main style={S.main}>
      <BrokerNav />
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div><h1 style={S.h1}>Agents</h1><p style={S.sub}>{rows.length} people</p></div>
        <a href="/me/team" style={{ minHeight: 52, padding: '0 22px', borderRadius: 16, background: '#d1006f', color: '#fff', display: 'inline-flex', alignItems: 'center', textDecoration: 'none', fontWeight: 500 }}>Invite agents</a>
      </header>
      <section style={S.card}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Agent', 'Office', 'Role', 'Board data', 'People', 'Last active'].map((h) => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td style={S.td}>{r.name}</td><td style={S.td}>{r.office ?? '—'}</td><td style={S.td}>{r.role.replace('_', ' ')}</td>
            <td style={S.td}>{label[r.data ?? 'not_started'] ?? r.data}</td><td style={S.td}>{r.homes}</td><td style={S.td}>{r.last ?? '—'}</td></tr>)}</tbody>
        </table>
      </section>
    </main>
  );
}
