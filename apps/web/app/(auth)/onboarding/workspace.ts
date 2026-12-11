import 'server-only';
import type { PoolClient } from 'pg';

export const HANDLE = /^[a-z][a-z0-9-]{2,29}$/;
// Handles become the VOW website path (keyline.ca/<handle>) and can't change later.
export const RESERVED_HANDLES = new Set(['app','api','admin','sign-in','sign-up','onboarding','pricing','legal','h','q','u','unsubscribe','broker','help','www','home','approvals','today','people','send','me','inbox','contacts','settings','radar','mail','equity','consent','invite','forgot-password','reset-password','staff-2fa','print','pass','p','valuations','workspace']);

export function isHandleCollision(error: unknown) {
  const pg = error as { code?: string; constraint?: string };
  return pg?.code === '23505' && pg.constraint === 'memberships_handle_uniq';
}

export async function createWorkspace(client: PoolClient, v: {
  userId: string;
  fullName: string;
  province: string;
  brokerageName: string;
  brokerageId: string;
  mailingAddress: string;
  handle: string;
  reco: string;
  /** This is passed only after the server has loaded a staff-approved, signed-in user's claim. */
  claimId?: string;
}) {
  const kind = v.claimId ? 'brokerage' : 'solo';
  const org = await client.query<{ id: string }>(
    `insert into organizations (name, province, brokerage_name, mailing_address, kind, brokerage_id) values ($1,$2,$3,$4,$5,$6) returning id`,
    [v.claimId ? v.brokerageName : v.fullName, v.province, v.brokerageName, v.mailingAddress, kind, v.brokerageId]);
  const orgId = org.rows[0]!.id;
  await client.query(
    `insert into memberships (org_id, user_id, role, keyline_role, handle, reco_registration_no, reco_verified_at)
     values ($1,$2,'owner',$3,$4,$5,case when $6::boolean then now() else null end)`,
    [orgId, v.userId, v.claimId ? 'broker_of_record' : 'agent', v.handle, v.reco, !!v.claimId]);
  await client.query("select set_config('app.org_id', $1, true)", [orgId]);
  await client.query(`insert into subscriptions (org_id, plan, status, home_limit, seats) values ($1, 'free', 'active', 25, 1) on conflict (org_id) do nothing`, [orgId]);
  await client.query('insert into auto_report_settings (org_id, user_id) values ($1, $2)', [orgId, v.userId]);
  await client.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1, $2, 'account.created', $3)`,
    [orgId, v.userId, JSON.stringify({ handle: v.handle, kind, brokerageId: v.brokerageId, ...(v.claimId ? { approvedClaim: v.claimId } : {}) })]);
}

export async function lockOnboarding(client: PoolClient, userId: string) {
  await client.query("select pg_advisory_xact_lock(hashtextextended('onboarding:' || $1::text, 0))", [userId]);
}

export async function lockBrokerage(client: PoolClient, brokerageId: string) {
  await client.query("select pg_advisory_xact_lock(hashtextextended('brokerage-team:' || $1::text, 0))", [brokerageId]);
}
