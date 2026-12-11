'use server';
/**
 * Onboarding. One flow for everyone:
 *   1. You: name, RECO registration number, realtor or broker of record.
 *   2. Your brokerage: pick it from the registry, or add it.
 *   3. Path: a realtor whose brokerage has a team workspace may ask to join it (the broker approves) or use
 *      Keyline on their own. A broker needs independently reviewed proof before opening a team. Two realtors at one brokerage never share clients unless they join the team workspace.
 * Agents invited by a brokerage skip this: accepting the invite gives them a membership.
 */
import { z } from 'zod';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { onboardingPath } from '@keyline/core';
import { auth } from '@/lib/auth';
import { createWorkspace, HANDLE, isHandleCollision, lockBrokerage, lockOnboarding, RESERVED_HANDLES } from './workspace';

const PROVINCES = ['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT'] as const;


export type BrokerageHit = { id: string; legal_name: string; reco_number: string | null; province: string; has_team: boolean; verified: boolean };

/** Registry lookup while typing. Needs a signed-in user; returns at most 8 brokerages, no client data. */
export async function searchBrokerages(q: string): Promise<BrokerageHit[]> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || q.trim().length < 2) return [];
  return (await getPool().query<BrokerageHit>('select * from brokerage_search($1)', [q.slice(0, 80)])).rows;
}

const Input = z.object({
  fullName: z.string().trim().min(2).max(80),
  recoNumber: z.string().trim().regex(/^[0-9A-Za-z-]{4,20}$/, 'Enter your RECO registration number'),
  iAm: z.enum(['realtor', 'broker']),
  brokerageId: z.string().uuid().optional().or(z.literal('')),
  brokerageName: z.string().trim().max(120).optional(),
  brokerageReco: z.string().trim().max(20).optional(),
  borName: z.string().trim().max(80).optional(),
  borEmail: z.string().trim().email().optional().or(z.literal('')),
  path: z.enum(['own', 'join']).default('own'),
  province: z.enum(PROVINCES),
  mailingAddress: z.string().trim().min(10).max(200),
  handle: z.string().trim().toLowerCase().regex(HANDLE, 'Use 3–30 letters, numbers or dashes'),
});

export type OnboardingState = { error?: string; field?: string };

export async function submitOnboarding(_prev: OnboardingState, form: FormData): Promise<OnboardingState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in');

  const parsed = Input.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    return { error: issue.message, field: String(issue.path[0]) };
  }
  const v = parsed.data;
  if (RESERVED_HANDLES.has(v.handle)) return { error: 'That web address is taken', field: 'handle' };
  if (!v.brokerageId && (!v.brokerageName || v.brokerageName.length < 2)) return { error: 'Pick your brokerage or add it', field: 'brokerageName' };
  if (!v.brokerageId && v.iAm === 'realtor' && !v.borEmail) return { error: "Add your broker of record's email: they approve your TREB data", field: 'borEmail' };

  if (!session.user.emailVerified) return { error: 'Verify your email before setting up a workspace.' };
  const client = await getPool().connect();
  let destination = '/me/data?welcome=1';
  let transactionOpen = false;
  try {
    await client.query('begin');
    transactionOpen = true;
    await lockOnboarding(client, session.user.id);
    if ((await client.query('select 1 from memberships where user_id = $1', [session.user.id])).rowCount) {
      destination = '/today';
    } else {
      const taken = await client.query('select 1 from memberships where handle = $1', [v.handle]);
      if (taken.rowCount) return { error: 'That web address is taken', field: 'handle' };

      const brokerageId = v.brokerageId || (await client.query<{ id: string }>('select brokerage_upsert($1,$2,$3,$4,$5,$6) as id',
        [v.brokerageName, v.brokerageReco || null, v.province, v.iAm === 'realtor' ? v.mailingAddress : null,
          v.iAm === 'realtor' ? v.borName || null : null, v.iAm === 'realtor' ? v.borEmail || null : null])).rows[0]!.id;
      await lockBrokerage(client, brokerageId);
      const b = (await client.query<{ legal_name: string; has_team: boolean }>(
        `select b.legal_name, exists (select 1 from organizations o where o.brokerage_id = b.id and o.kind = 'brokerage' and not o.is_demo) as has_team
         from brokerages b where b.id = $1`, [brokerageId])).rows[0];
      if (!b) return { error: 'That brokerage was not found', field: 'brokerageName' };
      await client.query('update users set full_name = $2 where id = $1', [session.user.id, v.fullName]);

      const route = onboardingPath(v.iAm, b.has_team, v.path);
      if (route === 'join_request') {
        await client.query('select request_join($1,$2,$3,$4,$5)', [brokerageId, session.user.id, v.recoNumber, v.handle, v.iAm === 'broker' ? 'Requests a team seat as broker of record' : null]);
        destination = '/onboarding/waiting';
      } else if (route === 'team_claim') {
        await client.query(
          `insert into brokerage_team_claims (brokerage_id, user_id, claimant_email, claimant_name, reco_registration_no, mailing_address, requested_handle)
           values ($1,$2,$3,$4,$5,$6,$7) on conflict (brokerage_id, user_id) where status = 'pending' do nothing`,
          [brokerageId, session.user.id, session.user.email, v.fullName, v.recoNumber, v.mailingAddress, v.handle]);
        destination = '/onboarding/team-claim';
      } else {
        await createWorkspace(client, { userId: session.user.id, fullName: v.fullName, province: v.province, brokerageName: b.legal_name,
          brokerageId, mailingAddress: v.mailingAddress, handle: v.handle, reco: v.recoNumber });
      }
    }
    await client.query('commit');
    transactionOpen = false;
  } catch (e) {
    if (isHandleCollision(e) || String((e as Error).message).includes('handle taken')) return { error: 'That web address is taken', field: 'handle' };
    if (String((e as Error).message).includes('team workspace unavailable')) {
      return { error: 'That brokerage’s team workspace is not available for new members.', field: 'brokerageName' };
    }
    throw e;
  } finally {
    if (transactionOpen) await client.query('rollback').catch(() => {});
    client.release();
  }
  redirect(destination);
}
