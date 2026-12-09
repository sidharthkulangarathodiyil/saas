'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getPool, withOrg } from '@keyline/db';
import { auth } from '@/lib/auth';

const Input = z.object({ handle: z.string().regex(/^[a-z][a-z0-9-]{2,29}$/), vow: z.literal('on'), emailOk: z.string().optional() });
export type JoinState = { error?: string };

/** Called after the homeowner is signed in: link them to the agent and wait for approval. */
export async function joinAgent(_p: JoinState, form: FormData): Promise<JoinState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: 'Sign in first.' };
  const v = Input.safeParse(Object.fromEntries(form));
  if (!v.success) return { error: 'Please accept the terms to continue.' };
  const a = (await getPool().query<{ org_id: string; user_id: string }>('select org_id, user_id from agent_by_handle($1)', [v.data.handle])).rows[0];
  if (!a) return { error: 'This agent is not on Keyline.' };
  const email = session.user.email.toLowerCase();

  await withOrg(a.org_id, async (tx) => {
    // Reuse the agent's existing contact for this email, otherwise create one.
    let contactId = (await tx.query<{ id: string }>(`select id from contacts where email = $1 and status <> 'deleted'`, [email])).rows[0]?.id;
    if (!contactId) {
      const [first, ...rest] = (session.user.name || '').split(' ');
      contactId = (await tx.query<{ id: string }>(
        `insert into contacts (org_id, assigned_user_id, first_name, last_name, email, source) values ($1,$2,$3,$4,$5,'portal') returning id`,
        [a.org_id, a.user_id, first || null, rest.join(' ') || null, email])).rows[0]!.id;
    }
    await tx.query(
      `insert into homeowner_accounts (org_id, user_id, contact_id, agent_user_id, vow_terms_accepted_at) values ($1,$2,$3,$4,now())
       on conflict (org_id, user_id) do nothing`, [a.org_id, session.user.id, contactId, a.user_id]);
    // They asked for reports: an inquiry (6 months implied). A ticked box is express consent (no expiry).
    await tx.query(
      `insert into consents (org_id, contact_id, channel, basis, basis_date, evidence) values ($1,$2,'email',$3,current_date,$4)`,
      [a.org_id, contactId, v.data.emailOk === 'on' ? 'express' : 'implied_inquiry',
       JSON.stringify({ source: 'portal_signup', handle: v.data.handle, user_id: session.user.id,
         wording: v.data.emailOk === 'on' ? 'Yes, send me my monthly home report and market updates by email. I can unsubscribe any time.' : null })]);
  });
  redirect('/home');
}
