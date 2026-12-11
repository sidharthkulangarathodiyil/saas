'use server';
/**
 * Onboarding step: create the agent's own account (a solo organization) and their permanent handle.
 * Agents who were invited by a brokerage skip this: accepting the invite gives them a membership.
 */
import { z } from 'zod';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { auth } from '@/lib/auth';

const PROVINCES = ['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT'] as const;
// Handles become the VOW website path (keyline.ca/<handle>) and can't change later.
const RESERVED = new Set(['app','api','admin','sign-in','sign-up','onboarding','pricing','legal','h','q','u','unsubscribe','broker','help','www','home','approvals','today','people','send','me','inbox','contacts','settings','radar','mail','equity','consent','invite','unsubscribe','forgot-password','reset-password','staff-2fa','print','pass','p','invite']);

const Input = z.object({
  fullName: z.string().trim().min(2).max(80),
  brokerageName: z.string().trim().min(2).max(120),
  province: z.enum(PROVINCES),
  mailingAddress: z.string().trim().min(10).max(200),
  handle: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9-]{2,29}$/, 'Use 3–30 letters, numbers or dashes'),
});

export type OnboardingState = { error?: string; field?: string };

export async function createSoloAccount(_prev: OnboardingState, form: FormData): Promise<OnboardingState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in');

  const parsed = Input.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    return { error: issue.message, field: String(issue.path[0]) };
  }
  const v = parsed.data;
  if (RESERVED.has(v.handle)) return { error: 'That web address is taken', field: 'handle' };

  const client = await getPool().connect();
  try {
    await client.query('begin');
    const taken = await client.query('select 1 from memberships where handle = $1', [v.handle]);
    if (taken.rowCount) { await client.query('rollback'); return { error: 'That web address is taken', field: 'handle' }; }
    const org = await client.query<{ id: string }>(
      `insert into organizations (name, province, brokerage_name, mailing_address)
       values ($1, $2, $3, $4) returning id`,
      [v.fullName, v.province, v.brokerageName, v.mailingAddress],
    );
    const orgId = org.rows[0]!.id;
    await client.query('update users set full_name = $2 where id = $1', [session.user.id, v.fullName]);
    await client.query(
      `insert into memberships (org_id, user_id, role, keyline_role, handle) values ($1, $2, 'owner', 'agent', $3)`,
      [orgId, session.user.id, v.handle],
    );
    await client.query("select set_config('app.org_id', $1, true)", [orgId]);
    // Everyone starts on the free plan; Stripe's webhook upgrades this row (0001 + 0017).
    await client.query(
      `insert into subscriptions (org_id, plan, status, home_limit, seats) values ($1, 'free', 'active', 25, 1)
       on conflict (org_id) do nothing`,
      [orgId],
    );
    await client.query('insert into auto_report_settings (org_id, user_id) values ($1, $2)', [orgId, session.user.id]);
    await client.query(
      `insert into audit_log (org_id, actor_user_id, action, target) values ($1, $2, 'account.created', $3)`,
      [orgId, session.user.id, JSON.stringify({ handle: v.handle })],
    );
    await client.query('commit');
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  redirect('/today');
}
