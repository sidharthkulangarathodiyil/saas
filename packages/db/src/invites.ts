/**
 * Team and brokerage invites. The raw token goes only in the email link;
 * we store its SHA-256 hash, so a database leak can't be used to join an org.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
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

export type InviteDeliveryStatus = 'sent' | 'failed' | 'unknown';
type ReservedInvite = { email: string; outcome: 'reserved'; id: string; token: string };
export type InviteReservation = ReservedInvite | { email: string; outcome: 'member' | 'already_invited' | 'unknown' };

export async function reserveTeamInvites(
  input: Omit<NewInvite, 'email'> & { emails: string[] },
): Promise<InviteReservation[]> {
  if (input.role === 'assistant' && !input.worksForUserId) throw new Error('An assistant invite needs the agent they work for');
  const emails = [...new Set(input.emails.map((email) => email.trim().toLowerCase()))];
  if (emails.length > 500 || emails.some((email) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) throw new Error('Invalid invitation list');
  const expires = new Date(Date.now() + (input.ttlDays ?? 7) * 86_400_000);

  return withOrg(input.orgId, async (tx) => {
    // Serialise single and bulk requests for this team, including from another app instance.
    // This lock ends at commit; it is never held during an email request.
    await tx.query("select pg_advisory_xact_lock(hashtextextended('team-invite:' || $1::text, 0))", [input.orgId]);
    const members = await tx.query<{ email: string }>(
      `select lower(u.email::text) as email from memberships m join users u on u.id = m.user_id
       where m.org_id = $1 and lower(u.email::text) = any($2::text[])`, [input.orgId, emails],
    );
    const pending = await tx.query<{ id: string; email: string; delivery_status: InviteDeliveryStatus | 'sending' }>(
      `select distinct on (i.email) id, lower(i.email::text) as email, delivery_status
       from invites i
       where org_id = $1 and i.email = any($2::citext[]) and accepted_at is null and expires_at > now()
       order by i.email, case delivery_status when 'sent' then 0 when 'failed' then 2 else 1 end, created_at desc`,
      [input.orgId, emails],
    );
    const memberEmails = new Set(members.rows.map((m) => m.email));
    const activeByEmail = new Map(pending.rows.map((p) => [p.email, p]));
    const attempts: Array<{ id: string; email: string; token_hash: string; retry: boolean }> = [];

    const reservations: InviteReservation[] = emails.map((email) => {
      if (memberEmails.has(email)) return { email, outcome: 'member' };
      const active = activeByEmail.get(email);
      if (active && active.delivery_status !== 'failed') {
        return { email, outcome: active.delivery_status === 'sent' ? 'already_invited' : 'unknown' };
      }
      const token = randomBytes(32).toString('base64url');
      const id = active?.id ?? randomUUID();
      attempts.push({ id, email, token_hash: hashToken(token), retry: Boolean(active) });
      return { id, email, token, outcome: 'reserved' };
    });
    if (!attempts.length) return reservations;

    const { rows } = await tx.query<{ id: string }>(
      `with attempts as (
         select * from jsonb_to_recordset($2::jsonb) as d(id uuid, email citext, token_hash text, retry boolean)
       ), retried as (
         update invites i set role = $3, office_id = $4, works_for_user_id = $5,
           token_hash = d.token_hash, expires_at = $6, created_by = $7, delivery_status = 'sending', delivery_attempted_at = now()
         from attempts d where d.retry and i.org_id = $1 and i.email = d.email and i.id = d.id
           and i.accepted_at is null and i.delivery_status = 'failed' returning i.id
       ), created as (
         insert into invites (id, org_id, email, role, office_id, works_for_user_id, token_hash, expires_at, created_by, delivery_status, delivery_attempted_at)
         select d.id, $1, d.email, $3, $4, $5, d.token_hash, $6, $7, 'sending', now() from attempts d where not d.retry
         returning id
       ), changed as (
         select id from retried union all select id from created
       ), recorded as (
         insert into audit_log (org_id, actor_user_id, action, target)
         select $1, $7, case when d.retry then 'invite.retried' else 'invite.created' end,
           jsonb_build_object('email', d.email, 'role', $3, 'invite_id', d.id)
         from attempts d join changed using (id)
       )
       select id from changed`,
      [input.orgId, JSON.stringify(attempts), input.role, input.officeId ?? null, input.worksForUserId ?? null, expires, input.createdBy],
    );
    const saved = new Set(rows.map(({ id }) => id));
    return reservations.map((r) => r.outcome === 'reserved' && !saved.has(r.id) ? { email: r.email, outcome: 'unknown' } : r);
  });
}

type InviteSettlement = ReservedInvite & ({ status: 'sent'; messageId: string } | { status: 'failed' | 'unknown' });

export async function finishTeamInvites(orgId: string, deliveries: InviteSettlement[]): Promise<void> {
  if (!deliveries.length) return;
  const data = deliveries.map((r) => ({
    id: r.id, token_hash: hashToken(r.token), status: r.status, message_id: r.status === 'sent' ? r.messageId : null,
  }));
  await withOrg(orgId, async (tx) => {
    const result = await tx.query(
      `update invites i set delivery_status = d.status, delivery_message_id = d.message_id
       from jsonb_to_recordset($2::jsonb) as d(id uuid, token_hash text, status text, message_id text)
       where i.org_id = $1 and i.id = d.id and i.token_hash = d.token_hash and i.delivery_status = 'sending'`,
      [orgId, JSON.stringify(data)],
    );
    if (result.rowCount !== deliveries.length) throw new Error('Could not record every invitation outcome');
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
