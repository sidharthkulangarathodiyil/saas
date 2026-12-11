import type { Tx } from '@keyline/db';

/** Limit by recency after selecting one record per calendar month, then plot from left to right. */
export async function contactValuationHistory(tx: Tx, propertyId: string) {
  return (await tx.query<{ date: string; mid: string }>(
    `select as_of::text as date, mid
     from (
       select distinct on (date_trunc('month', as_of::timestamp)) as_of, mid
       from valuations
       where property_id = $1 and mid is not null
       order by date_trunc('month', as_of::timestamp) desc, as_of desc, created_at desc, id desc
       limit 24
     ) recent_months
     order by as_of asc`,
    [propertyId],
  )).rows;
}
