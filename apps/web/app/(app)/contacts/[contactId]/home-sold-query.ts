import type { Tx } from '@keyline/db';
export async function pendingSold(tx: Tx, contactId: string) {
  return (await tx.query<{ id: string; sold_price: string | null }>(
    `select id, sold_price from home_sold_events where contact_id = $1 and next_step is null order by created_at desc limit 1`, [contactId])).rows[0] ?? null;
}
