import { withOrg } from '@keyline/db';
import { buttonVariants } from '@/components/ui/button';
import { requireBroker, S, BrokerNav } from '@/lib/broker';
import { Button } from '@/components/ui/button';
import { decideJoin, removeAgent } from './actions';

export default async function BrokerAgents() {
  const a = await requireBroker('brokerage.seats');
  const rows = await withOrg(a.orgId, async (tx) => (await tx.query<{ user_id: string; reco: string | null; reco_ok: boolean; name: string; office: string | null; role: string; data: string | null; homes: string; last: string | null }>(
    `select m.user_id, m.reco_registration_no as reco, m.reco_verified_at is not null as reco_ok, coalesce(u.full_name, u.email) as name, o.name as office, m.keyline_role::text as role,
            (select status::text from board_agreements b where b.user_id = m.user_id order by updated_at desc limit 1) as data,
            (select count(*) from contacts c where c.assigned_user_id = m.user_id and c.status = 'active') as homes,
            (select max(s."updatedAt")::date::text from auth_session s where s."userId" = m.user_id::text) as last
     from memberships m join users u on u.id = m.user_id left join offices o on o.id = m.office_id
     where m.org_id = $1 order by u.full_name`, [a.orgId])).rows);
  const requests = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string; name: string; email: string; reco: string | null; handle: string | null; note: string | null; at: string }>(
    `select j.id, coalesce(u.full_name, u.email) as name, u.email, j.reco_registration_no as reco, j.handle::text as handle, j.note, j.created_at::date::text as at
     from join_requests j join users u on u.id = j.user_id where j.org_id = $1 and j.status = 'pending' order by j.created_at`, [a.orgId])).rows);
  const label: Record<string, string> = { approved: 'Connected', waiting_broker: 'Waiting for you', declined: 'Declined', expired: 'Expired', not_started: 'Not started' };
  return (
    <main className={S.main}>
      <BrokerNav />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className={S.h1}>Agents</h1><p className={S.sub}>{rows.length} people</p></div>
        <a href="/me/team" className={buttonVariants({ variant: 'primary' })}>Invite agents</a>
      </header>
      {requests.length ? (
        <section className="grid gap-3 rounded-xl bg-warning-soft p-5">
          <h2 className="font-semibold">Waiting to join ({requests.length})</h2>
          {requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-4 shadow-card">
              <div className="min-w-0 flex-1"><div className="font-semibold">{r.name}</div>
                <div className="text-sm text-muted-foreground">{r.email}{r.reco ? ` · RECO ${r.reco}` : ''} · asked {r.at}{r.note ? ` · ${r.note}` : ''}</div></div>
              <a href={`https://www.reco.on.ca/`} target="_blank" rel="noreferrer" className="text-sm font-medium text-violet">Check RECO register</a>
              <form action={decideJoin}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="decision" value="decline" /><Button size="sm">Decline</Button></form>
              <form action={decideJoin}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="decision" value="approve" /><Button size="sm" variant="primary">Approve</Button></form>
            </div>))}
        </section>) : null}
      <section className={S.card}>
        <table className="w-full border-collapse">
          <thead><tr>{['Agent', 'Office', 'Role', 'RECO', 'Board data', 'People', 'Last active', ''].map((h) => <th key={h} className={S.th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td className={S.td}>{r.name}</td><td className={S.td}>{r.office ?? '—'}</td><td className={S.td}>{r.role.replaceAll('_', ' ')}</td><td className={S.td}>{r.reco ? <span className={r.reco_ok ? '' : 'text-warning'}>{r.reco}{r.reco_ok ? '' : ' (not checked)'}</span> : '—'}</td>
            <td className={S.td}>{label[r.data ?? 'not_started'] ?? r.data}</td><td className={S.td}>{r.homes}</td><td className={S.td}>{r.last ?? '—'}</td>
            <td className={S.td}>{r.user_id !== a.userId ? (
              <details className="relative"><summary className="cursor-pointer text-sm text-destructive">Remove</summary>
                <form action={removeAgent} className="absolute right-0 z-10 mt-2 grid w-72 gap-2 rounded-lg bg-card p-4 text-sm shadow-lift ring-1 ring-border">
                  <input type="hidden" name="userId" value={r.user_id} />
                  <p>{r.name} loses access now. Their {r.homes} people stay with the brokerage and move to you.</p>
                  <Button size="sm" variant="danger">Remove from brokerage</Button>
                </form></details>) : null}</td></tr>)}</tbody>
        </table>
      </section>
    </main>
  );
}
