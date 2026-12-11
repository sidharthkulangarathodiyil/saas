'use server';

import { z } from 'zod';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { auth } from '@/lib/auth';
import { createWorkspace, HANDLE, isHandleCollision, lockBrokerage, lockOnboarding, RESERVED_HANDLES } from '../workspace';

const Input = z.object({
  claim: z.string().uuid(),
  handle: z.string().trim().toLowerCase().regex(HANDLE),
});

export async function activateTeam(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in');
  if (!session.user.emailVerified) return { error: 'Verify your email before opening your workspace.' };
  const parsed = Input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: 'Enter a web address with 3–30 letters, numbers or dashes.' };
  const { claim, handle } = parsed.data;
  if (RESERVED_HANDLES.has(handle)) return { error: 'That web address is taken.' };

  const client = await getPool().connect();
  let transactionOpen = false;
  try {
    await client.query('begin');
    transactionOpen = true;
    await lockOnboarding(client, session.user.id);
    const existing = (await client.query('select 1 from memberships where user_id = $1', [session.user.id])).rowCount;
    if (existing) redirect('/today');
    const target = (await client.query<{ brokerage_id: string }>(
      'select brokerage_id from brokerage_team_claims where id = $1 and user_id = $2', [claim, session.user.id])).rows[0];
    if (!target) return { error: 'You do not have an approved brokerage claim.' };
    await lockBrokerage(client, target.brokerage_id);

    const approved = (await client.query<{
      legal_name: string; province: string; claimant_name: string; reco_registration_no: string; mailing_address: string; has_team: boolean;
    }>(`select b.legal_name, b.province, c.claimant_name, c.reco_registration_no, c.mailing_address,
             exists (select 1 from organizations o where o.brokerage_id = b.id and o.kind = 'brokerage' and not o.is_demo) as has_team
        from brokerage_team_claims c join brokerages b on b.id = c.brokerage_id
        where c.id = $1 and c.user_id = $2 and c.claimant_email = $3 and c.status = 'approved'
          and b.verified_at is not null and nullif(trim(b.reco_number), '') is not null`, [claim, session.user.id, session.user.email])).rows[0];
    if (!approved) return { error: 'Keyline has not approved this brokerage claim.' };
    if (approved.has_team) return { error: 'That brokerage already has a team workspace. Ask its administrator for access.' };

    await createWorkspace(client, { userId: session.user.id, fullName: approved.claimant_name, province: approved.province,
      brokerageName: approved.legal_name, brokerageId: target.brokerage_id, mailingAddress: approved.mailing_address,
      handle, reco: approved.reco_registration_no, claimId: claim });
    await client.query('commit');
    transactionOpen = false;
  } catch (e) {
    if (isHandleCollision(e)) return { error: 'That web address is taken. Try another one.' };
    if ((e as { constraint?: string })?.constraint === 'organizations_one_team_per_brokerage') {
      return { error: 'That brokerage already has a team workspace. Ask its administrator for access.' };
    }
    throw e;
  } finally {
    if (transactionOpen) await client.query('rollback').catch(() => {});
    client.release();
  }
  redirect('/me/data?welcome=1');
}
