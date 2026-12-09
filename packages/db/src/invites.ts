/**
 * Team and brokerage invites. The raw token goes only in the email link;
 * we store its SHA-256 hash, so a database leak can't be used to join an org.
 */
import { createHash, randomBytes } from 'node:crypto';
import { withOrg, type Tx } from './client.js';

export type KeylineRole = 'broker_of_record' | 'office_manager' | 'agent' | 'team_lead' | 'assistant' | 'viewer';

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export interface NewInvite {
  orgId: string;
  email: string;
  role: KeylineRole;
  officeId?: string;
  worksForUserId?: string;
  createdBy: string;
  ttlDays?: number;
}

export async function createInvite(i: NewInvite): Promise<{ id: string; token: string; expiresAt: Date }> {
  if (i.role === 'assistant' && !i.worksForUserId) throw new Error('An assistant invite needs the agent they work for');
  const email = i.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Invalid email');
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + (i.ttlDays ?? 7) * 86400_000);
  return withOrg(i.orgId, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into invites (org_id, email, role, office_id, works_for_user_id, token_hash, expires_at, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [i.orgId, email, i.role, i.officeId ?? null, i.worksForUserId ?? null, hashToken(token), expiresAt, i.createdBy],
    );
    await audit(tx, i.orgId, i.createdBy, 'invite.created', { email, role: i.role });
    return { id: rows[0]!.id, token, expiresAt };
  });
}

export type AcceptResult = { ok: true; orgId: string; role: KeylineRole } | { ok: false; reason: 'not_found' | 'expired' | 'used' | 'email_mismatch' };

/**
 * Accept with the token from the email. Runs as a SECURITY DEFINER function in SQL
 * (accept_invite, migration 0006) because the user has no org yet, so RLS would hide the row.
 */
export async function acceptInvite(token: string, userId: string, userEmail: string, tx: Tx): Promise<AcceptResult> {
  const { rows } = await tx.query<{ result: AcceptResult }>('select accept_invite($1, $2, $3) as result', [
    hashToken(token), userId, userEmail.trim().toLowerCase(),
  ]);
  return rows[0]!.result;
}

export async function audit(tx: Tx, orgId: string, actorUserId: string | null, action: string, detail: unknown) {
  await tx.query('insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,$3,$4)', [
    orgId, actorUserId, action, JSON.stringify(detail),
  ]);
}
