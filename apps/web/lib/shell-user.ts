import { headers } from 'next/headers';
import { can } from '@keyline/core';
import { withOrg } from '@keyline/db';
import type { ShellUser } from '@/components/keyline/app-shell';
import { auth } from '@/lib/auth';
import { getActor } from '@/lib/session';
import { isDemoOrg } from '@/lib/demo';

/** Who is signed in plus the two sidebar counts. Pages still do their own requireActor() checks. */
export async function getShellUser(): Promise<ShellUser> {
  const [session, actor] = await Promise.all([auth.api.getSession({ headers: await headers() }), getActor()]);
  const user: ShellUser = { name: session?.user.name || session?.user.email || 'You', email: session?.user.email ?? '', isBroker: false, demo: false, inbox: 0, approvals: 0 };
  if (!actor) return user;
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const [counts, demo] = await Promise.all([
    withOrg(actor.orgId, async (tx) => (await tx.query<{ inbox: string; approvals: string }>(
      `select (select count(*) from messages m join contacts c on c.id = m.contact_id
                where m.direction = 'inbound' and m.handled_at is null and c.assigned_user_id = $1) as inbox,
              (select count(*) from homeowner_accounts where status = 'pending' and agent_user_id = $1) as approvals`, [book])).rows[0]!),
    isDemoOrg(actor.orgId),
  ]);
  return { ...user, isBroker: can(actor, 'compliance.log.read'), demo, inbox: Number(counts.inbox), approvals: Number(counts.approvals) };
}
