import { withOrg } from '@keyline/db';
import { can, seatsUsed, type Role } from '@keyline/core';
import { requireActor } from '@/lib/session';
import { InviteForm } from './invite-form';
import { BulkInvite } from './bulk-invite';
import { Page } from '@/components/keyline/page';
import { Card, CardRow } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const INVITE_DELIVERY = { sent: 'Invited', failed: 'Not sent', sending: 'Send not confirmed', unknown: 'Send not confirmed' } as const;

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
    const p = await tx.query<{ id: string; email: string; role: Role; delivery_status: keyof typeof INVITE_DELIVERY }>(
      `select id, email, role, delivery_status from invites
       where org_id = $1 and accepted_at is null and expires_at > now() order by created_at desc`, [actor.orgId]);
    return { members: m.rows, pending: p.rows };
  });
  const seats = seatsUsed(members.map((m) => m.keyline_role));

  return (
    <Page title="Your team" back={{ href: '/me', label: 'Me' }}
      subtitle={`${seats} paid ${seats === 1 ? 'seat' : 'seats'} · assistants and viewers are free`}>
      {can(actor, 'brokerage.seats') ? <BulkInvite /> : null}
      {can(actor, 'team.invite') ? <InviteForm /> : null}
      <Card className="px-6 py-2">
        {members.map((m) => (
          <CardRow key={m.user_id}>
            <span className="flex items-center gap-3"><Avatar name={m.full_name ?? m.email} />{m.full_name ?? m.email}{m.user_id === actor.userId ? <span className="text-muted-foreground"> (you)</span> : null}</span>
            <Badge>{LABEL[m.keyline_role]}</Badge>
          </CardRow>
        ))}
        {pending.map((p) => (
          <CardRow key={p.id}>
            <span className="flex items-center gap-3 text-muted-foreground"><Avatar name={p.email} muted />{p.email}</span>
            <Badge tone={p.delivery_status === 'failed' ? 'danger' : 'warning'}>{INVITE_DELIVERY[p.delivery_status]} · {LABEL[p.role]}</Badge>
          </CardRow>
        ))}
      </Card>
    </Page>
  );
}

function Avatar({ name, muted }: { name: string; muted?: boolean }) {
  return <span className={`grid size-9 place-items-center rounded-full text-sm font-semibold ${muted ? 'bg-muted text-muted-foreground' : 'bg-secondary text-violet'}`}>{name.trim()[0]?.toUpperCase() ?? '?'}</span>;
}
