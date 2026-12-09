/** Applies an unsubscribe right away (CASL allows 10 business days; we never wait). */
import { verifyUnsubToken, unsubscribeDeadline, toISODate } from '@keyline/core';
import { withOrg } from '@keyline/db';

export async function applyUnsubscribe(token: string, source: 'link' | 'one_click'): Promise<'ok' | 'invalid'> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET not set');
  const p = verifyUnsubToken(token, secret);
  if (!p) return 'invalid';
  await withOrg(p.o, async (tx) => {
    const already = await tx.query(
      `select 1 from consent_withdrawals where contact_id = $1 and channel in ($2, 'all') and applied_at is not null`, [p.c, p.ch]);
    if (already.rowCount) return;
    await tx.query(
      `insert into consent_withdrawals (org_id, contact_id, channel, requested_at, effective_by, applied_at, source)
       values ($1, $2, $3, now(), $4, now(), $5)`,
      [p.o, p.c, p.ch, unsubscribeDeadline(toISODate(new Date())), source]);
    await tx.query(`insert into audit_log (org_id, action, target) values ($1, 'consent.withdrawn', $2)`,
      [p.o, JSON.stringify({ contact_id: p.c, channel: p.ch, source })]);
  });
  return 'ok';
}
