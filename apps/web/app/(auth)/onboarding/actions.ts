'use server';
/**
 * Onboarding. One flow for everyone:
 *   1. You: name, RECO registration number, realtor or broker of record.
 *   2. Your brokerage: pick it from the registry, or add it.
 *   3. Path: a realtor whose brokerage has a team workspace may ask to join it (the broker approves) or use
 *      Keyline on their own; otherwise a realtor gets a private solo workspace and a broker gets the brokerage's
 *      team workspace. Two realtors at one brokerage never share clients unless they join the team workspace.
 * Agents invited by a brokerage skip this: accepting the invite gives them a membership.
 */
import { z } from 'zod';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { onboardingPath } from '@keyline/core';
import { auth } from '@/lib/auth';

const PROVINCES = ['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT'] as const;
// Handles become the VOW website path (keyline.ca/<handle>) and can't change later.
const RESERVED = new Set(['app','api','admin','sign-in','sign-up','onboarding','pricing','legal','h','q','u','unsubscribe','broker','help','www','home','approvals','today','people','send','me','inbox','contacts','settings','radar','mail','equity','consent','invite','forgot-password','reset-password','staff-2fa','print','pass','p','valuations']);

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
  handle: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9-]{2,29}$/, 'Use 3–30 letters, numbers or dashes'),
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
  if (RESERVED.has(v.handle)) return { error: 'That web address is taken', field: 'handle' };
  if (!v.brokerageId && (!v.brokerageName || v.brokerageName.length < 2)) return { error: 'Pick your brokerage or add it', field: 'brokerageName' };
  if (!v.brokerageId && v.iAm === 'realtor' && !v.borEmail) return { error: "Add your broker of record's email: they approve your TREB data", field: 'borEmail' };

  const db = getPool();
  const client = await db.connect();
  let joined = false;
  try {
    await client.query('begin');
    const taken = await client.query('select 1 from memberships where handle = $1', [v.handle]);
    if (taken.rowCount) { await client.query('rollback'); return { error: 'That web address is taken', field: 'handle' }; }

    const brokerageId = v.brokerageId || (await client.query<{ id: string }>('select brokerage_upsert($1,$2,$3,$4,$5,$6) as id',
      [v.brokerageName, v.brokerageReco || null, v.province, v.mailingAddress, v.iAm === 'broker' ? v.fullName : v.borName || null, v.iAm === 'broker' ? session.user.email : v.borEmail || null])).rows[0]!.id;
    const b = (await client.query<{ legal_name: string; has_team: boolean }>(
      `select b.legal_name, exists (select 1 from organizations o where o.brokerage_id = b.id and o.kind = 'brokerage') as has_team from brokerages b where b.id = $1`, [brokerageId])).rows[0];
    if (!b) { await client.query('rollback'); return { error: 'That brokerage was not found', field: 'brokerageName' }; }
    await client.query('update users set full_name = $2 where id = $1', [session.user.id, v.fullName]);

    // Joining an existing team workspace (always for a broker whose brokerage already has one).
    const route = onboardingPath(v.iAm, b.has_team, v.path);
    if (route === 'join_request') {
      try {
        await client.query('select request_join($1,$2,$3,$4,$5)', [brokerageId, session.user.id, v.recoNumber, v.handle, v.iAm === 'broker' ? 'Says they are the broker of record' : null]);
      } catch (e) {
        await client.query('rollback');
        if (String((e as Error).message).includes('handle taken')) return { error: 'That web address is taken', field: 'handle' };
        throw e;
      }
      await client.query('commit');
      joined = true;
    } else {
      const kind = route === 'team_workspace' ? 'brokerage' : 'solo';
      const org = await client.query<{ id: string }>(
        `insert into organizations (name, province, brokerage_name, mailing_address, kind, brokerage_id) values ($1,$2,$3,$4,$5,$6) returning id`,
        [kind === 'brokerage' ? b.legal_name : v.fullName, v.province, b.legal_name, v.mailingAddress, kind, brokerageId]);
      const orgId = org.rows[0]!.id;
      await client.query(
        `insert into memberships (org_id, user_id, role, keyline_role, handle, reco_registration_no) values ($1,$2,'owner',$3,$4,$5)`,
        [orgId, session.user.id, kind === 'brokerage' ? 'broker_of_record' : 'agent', v.handle, v.recoNumber]);
      await client.query("select set_config('app.org_id', $1, true)", [orgId]);
      // Everyone starts on the free plan; Stripe's webhook upgrades this row (0001 + 0017).
      await client.query(`insert into subscriptions (org_id, plan, status, home_limit, seats) values ($1, 'free', 'active', 25, 1) on conflict (org_id) do nothing`, [orgId]);
      await client.query('insert into auto_report_settings (org_id, user_id) values ($1, $2)', [orgId, session.user.id]);
      await client.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1, $2, 'account.created', $3)`,
        [orgId, session.user.id, JSON.stringify({ handle: v.handle, kind, brokerageId, reco: v.recoNumber })]);
      await client.query('commit');
    }
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  redirect(joined ? '/onboarding/waiting' : '/me/data?welcome=1');
}
