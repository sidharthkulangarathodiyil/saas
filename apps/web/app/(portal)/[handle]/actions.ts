'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getPool, withOrg } from '@keyline/db';
import { auth } from '@/lib/auth';
import { recordPortalSignup } from '@/lib/portal-signup';

const Input = z.object({ handle: z.string().regex(/^[a-z][a-z0-9-]{2,29}$/), vow: z.literal('on'), emailOk: z.string().optional() });
export type JoinState = { error?: string };

/** Called after the homeowner is signed in: link them to the agent and wait for approval. */
export async function joinAgent(_p: JoinState, form: FormData): Promise<JoinState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: 'Sign in first.' };
  if (!session.user.emailVerified) return { error: 'Verify your email before connecting to an agent.' };
  const v = Input.safeParse(Object.fromEntries(form));
  if (!v.success) return { error: 'Please accept the terms to continue.' };
  const a = (await getPool().query<{ org_id: string; user_id: string }>('select org_id, user_id from agent_by_handle($1)', [v.data.handle])).rows[0];
  if (!a) return { error: 'This agent is not on Keyline.' };

  const joined = await withOrg(a.org_id, (tx) => recordPortalSignup(tx, {
    orgId: a.org_id, agentUserId: a.user_id, userId: session.user.id, email: session.user.email.trim().toLowerCase(),
    name: session.user.name || '', handle: v.data.handle, expressEmail: v.data.emailOk === 'on',
  }));
  if (!joined) return { error: 'We couldn’t connect your account automatically. Please ask your agent for help.' };
  redirect('/home');
}
