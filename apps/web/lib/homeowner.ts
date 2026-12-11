/** The signed-in homeowner's approved account, or a redirect. Homeowners belong to no org as members. */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { auth } from './auth';
import { trackPortal } from './track';

export interface Homeowner { userId: string; orgId: string; contactId: string; agentUserId: string }

export async function requireHomeowner(next: string): Promise<Homeowner> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const a = (await getPool().query<{ org_id: string; contact_id: string; agent_user_id: string }>(
    `select org_id, contact_id, agent_user_id from homeowner_accounts_for($1) where status = 'approved' limit 1`, [session.user.id])).rows[0];
  if (!a) redirect('/home');
  await trackPortal(a.org_id, a.contact_id, next);
  return { userId: session.user.id, orgId: a.org_id, contactId: a.contact_id, agentUserId: a.agent_user_id };
}
