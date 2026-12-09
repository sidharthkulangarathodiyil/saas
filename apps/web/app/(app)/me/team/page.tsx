import { withOrg } from '@keyline/db';
import { can, seatsUsed, type Role } from '@keyline/core';
import { requireActor } from '@/lib/session';
import { InviteForm } from './invite-form';

const LABEL: Record<Role, string> = {
  broker_of_record: 'Broker of record', office_manager: 'Office manager', agent: 'Agent', team_lead: 'Team lead',
  assistant: 'Assistant · free', viewer: 'View only · free', homeowner: 'Homeowner',
};

export default async function TeamPage() {
  const actor = await requireActor();
  const { members, pending } = await withOrg(actor.orgId, async (tx) => {
    const m = await tx.query<{ user_id: string; full_name: string | null; email: string; keyline_role: Role }>(
      `select m.user_id, u.full_name, u.email, m.keyline_role from memberships m join users u on u.id = m.user_id
       where m.org_id = $1 order by m.keyline_role, u.full_name`, [actor.orgId]);
    const p = await tx.query<{ email: string; role: Role; expires_at: Date }>(
      `select email, role, expires_at from invites where accepted_at is null and expires_at > now() order by created_at desc`);
    return { members: m.rows, pending: p.rows };
  });
  const seats = seatsUsed(members.map((m) => m.keyline_role));

  return (
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 22 }}>
      <a href="/me" style={{ color: '#6d3ff2', fontWeight: 500, textDecoration: 'none' }}>← Me</a>
      <header>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 600 }}>Your team</h1>
        <p style={{ margin: '6px 0 0', color: '#5c5870', fontSize: 17 }}>{seats} paid {seats === 1 ? 'seat' : 'seats'} · assistants and viewers are free</p>
      </header>
      {can(actor, 'team.invite') ? <InviteForm /> : null}
      <section style={card}>
        {members.map((m) => (
          <div key={m.user_id} style={row}>
            <span>{m.full_name ?? m.email}{m.user_id === actor.userId ? ' (you)' : ''}</span>
            <span style={pill}>{LABEL[m.keyline_role]}</span>
          </div>
        ))}
        {pending.map((p) => (
          <div key={p.email} style={row}>
            <span style={{ color: '#5c5870' }}>{p.email}</span>
            <span style={pill}>Invited · {LABEL[p.role]}</span>
          </div>
        ))}
      </section>
    </main>
  );
}

const card = { background: '#fff', borderRadius: 24, padding: '8px 24px', boxShadow: '0 1px 2px rgba(59,10,87,.05),0 8px 24px rgba(59,10,87,.06)' } as const;
const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '16px 4px', borderBottom: '1px solid #efebf8', fontSize: 16 } as const;
const pill = { fontSize: 13, fontWeight: 500, padding: '3px 10px', borderRadius: 999, background: '#f3efff', color: '#5c5870', whiteSpace: 'nowrap' } as const;
