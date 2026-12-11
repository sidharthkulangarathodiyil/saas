/** Resolves the signed-in actor against their current workspace memberships, never a role preference. */
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { activeWorkspace, type Actor, type Role } from '@keyline/core';
import { auth } from './auth';

const WORKSPACE_COOKIE = 'keyline_workspace';
export const WORKSPACE_SELECTION_PATH = '/workspace/select';

export type Workspace = Actor & { name: string; kind: 'solo' | 'brokerage' };

export const getWorkspaceContext = cache(async () => {
  const [session, jar] = await Promise.all([auth.api.getSession({ headers: await headers() }), cookies()]);
  if (!session) return { session: null, workspaces: [], actor: null, hasMembership: false };
  const { rows } = await getPool().query<{
    org_id: string; office_id: string | null; keyline_role: Role;
    works_for_user_id: string | null; name: string; kind: Workspace['kind']; active: boolean;
  }>(
    `select m.org_id, m.office_id, m.keyline_role, m.works_for_user_id, o.name, o.kind, o.suspended_at is null as active
     from memberships m join organizations o on o.id = m.org_id
     where m.user_id = $1
     order by o.name, o.id`,
    [session.user.id],
  );
  const workspaces: Workspace[] = rows.filter((m) => m.active).map((m) => ({
    userId: session.user.id,
    orgId: m.org_id,
    role: m.keyline_role,
    name: m.name,
    kind: m.kind,
    ...(m.office_id ? { officeId: m.office_id } : {}),
    ...(m.works_for_user_id ? { worksForUserId: m.works_for_user_id } : {}),
  }));
  const [cookieUser, cookieOrg] = (jar.get(WORKSPACE_COOKIE)?.value ?? '').split(':');
  const actor = activeWorkspace(workspaces, cookieUser === session.user.id ? cookieOrg : undefined);
  return { session, workspaces, actor, hasMembership: rows.length > 0 };
});

export async function getActor(): Promise<Actor | null> {
  return (await getWorkspaceContext()).actor;
}

/** The cookie is a preference, not an entitlement. Recheck the current memberships before writing it. */
export async function selectWorkspace(orgId: string): Promise<boolean> {
  const { session, workspaces } = await getWorkspaceContext();
  if (!session || !workspaces.some((workspace) => workspace.orgId === orgId)) return false;
  const jar = await cookies();
  jar.set(WORKSPACE_COOKIE, `${session.user.id}:${orgId}`, {
    path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 24 * 60 * 60,
  });
  return true;
}

export async function requireActor(): Promise<Actor> {
  const { session, hasMembership, actor } = await getWorkspaceContext();
  if (!session) redirect('/sign-in');
  if (actor) return actor;
  if (hasMembership) redirect(WORKSPACE_SELECTION_PATH);
  redirect((await isStaff(session.user.id)) ? '/admin' : '/onboarding');
}

/** Keyline staff (platform_admins). Staff with no brokerage of their own belong in /admin, not onboarding. */
export async function isStaff(userId: string): Promise<boolean> {
  return !!(await getPool().query<{ r: string | null }>('select is_platform_admin($1) as r', [userId])).rows[0]?.r;
}
