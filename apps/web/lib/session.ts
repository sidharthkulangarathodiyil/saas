/**
 * The signed-in person, as an Actor for @keyline/core's can().
 * Every server page and action starts with requireActor().
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import type { Actor, Role } from '@keyline/core';
import { auth } from './auth';

export async function getActor(): Promise<Actor | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  // memberships has no RLS: it is how we find the org in the first place.
  const { rows } = await getPool().query<{ org_id: string; office_id: string | null; keyline_role: Role; works_for_user_id: string | null }>(
    `select m.org_id, m.office_id, m.keyline_role, m.works_for_user_id from memberships m join organizations o on o.id = m.org_id
     where m.user_id = $1 and o.suspended_at is null
     order by (m.keyline_role = 'broker_of_record') desc limit 1`,
    [session.user.id],
  );
  const m = rows[0];
  if (!m) return null;
  return {
    userId: session.user.id,
    orgId: m.org_id,
    role: m.keyline_role,
    ...(m.office_id ? { officeId: m.office_id } : {}),
    ...(m.works_for_user_id ? { worksForUserId: m.works_for_user_id } : {}),
  };
}

/** Signed in AND part of an org. No org yet → onboarding. */
export async function requireActor(): Promise<Actor> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in');
  const actor = await getActor();
  if (!actor) redirect((await isStaff(session.user.id)) ? '/admin' : '/onboarding');
  return actor;
}

/** Keyline staff (platform_admins). Staff with no brokerage of their own belong in /admin, not onboarding. */
export async function isStaff(userId: string): Promise<boolean> {
  return !!(await getPool().query<{ r: string | null }>('select is_platform_admin($1) as r', [userId])).rows[0]?.r;
}
