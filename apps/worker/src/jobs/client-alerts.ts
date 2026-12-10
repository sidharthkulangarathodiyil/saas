/**
 * Board events → client alerts. When a listing event (listed, price cut, sold, expired...) is for a home
 * one of our agents' clients owns, write a per-org alert into listing_events. Today and Notifications read it.
 * The client's own agent listing it (same brokerage) is marked so it isn't shown as a threat.
 */
import pg from 'pg';

const JOB = 'client-alerts';

export async function runClientAlerts(db: pg.Pool): Promise<number> {
  const c = await db.connect();
  try {
    await c.query('begin');
    await c.query(`insert into job_cursors (job) values ($1) on conflict do nothing`, [JOB]);
    const cur = await c.query<{ position: string }>(`select position from job_cursors where job = $1 for update`, [JOB]);
    const from = Number(cur.rows[0]!.position);
    const max = await c.query<{ m: string | null }>(`select max(id) as m from feed_listing_events where id > $1 and id <= $1 + 5000`, [from]);
    const to = max.rows[0]?.m ? Number(max.rows[0].m) : from;
    if (to === from) { await c.query('commit'); return 0; }
    const ins = await c.query(
      `insert into listing_events (org_id, contact_id, listing_id, type, event_date, by_own_brokerage, priority)
       select o.org_id, o.contact_id, fe.listing_id, fe.type, fe.event_date,
              coalesce(lower(trim(l.listing_brokerage)) = lower(trim(org.brokerage_name)), false),
              case when fe.type in ('listed','relisted','expired','terminated') then 'high'
                   when fe.type in ('sold','price_change','withdrawn') then 'medium' else 'low' end
       from feed_listing_events fe
       join listings l on l.id = fe.listing_id and l.transaction_type = 'sale'
       join properties p on p.postal_code = l.postal_code
                         and split_part(p.address_line, ' ', 1) = l.street_number
                         and coalesce(p.unit, '') = coalesce(l.unit, '')
       join ownerships o on o.property_id = p.id and o.ended_at is null
       join organizations org on org.id = o.org_id
       where fe.id > $1 and fe.id <= $2
         and fe.type in ('listed','price_change','pending','sold','expired','terminated','withdrawn','relisted')
         and org_has_feed(o.org_id, 'dla')`,
      [from, to]);
    await c.query(
      `insert into home_sold_events (org_id, contact_id, listing_key, sold_price, sold_on)
       select le.org_id, le.contact_id, l.listing_key, l.sold_price, l.closing_date
       from listing_events le join listings l on l.id = le.listing_id
       where le.type = 'sold' and not le.by_own_brokerage and le.created_at > now() - interval '5 minutes'
         and not exists (select 1 from home_sold_events h where h.contact_id = le.contact_id and h.listing_key = l.listing_key)`);
    await c.query(`update job_cursors set position = $2, updated_at = now() where job = $1`, [JOB, to]);
    await c.query('commit');
    return ins.rowCount ?? 0;
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
