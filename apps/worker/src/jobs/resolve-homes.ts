/**
 * Worker job: turn queued addresses into homes, ownerships and values.
 * Runs every 30 seconds; claims a batch with SKIP LOCKED so several workers never double-process.
 */
import pg from 'pg';
import { resolveHome, toISODate, type FeedListing, type CompSale, type HomeDeps } from '@keyline/core';
import { geocode } from '../adapters/google.js';

const BATCH = 25;
const MAX_ATTEMPTS = 5;

interface QueueRow {
  id: string; org_id: string; contact_id: string; address_line: string; unit: string | null;
  city: string | null; province: string | null; postal_code: string | null;
  closing_date: string | null; purchase_price: string | null; attempts: number;
  data_board: 'DEMO' | 'TRREB' | null;
}

export function makeDeps(db: pg.Pool, scope: { orgId: string; board: QueueRow['data_board'] }): HomeDeps {
  const { board, orgId } = scope;
  const feed = board === 'DEMO' ? 'vow' : 'dla';
  return {
    geocode,
    async listingsAt(postalCode, streetNumber) {
      if (!board) return [];
      const { rows } = await db.query(
        `select id, street_number, street_name, unit, postal_code, property_type, beds, baths, sqft,
                latitude, longitude, status,
                case when closing_date <= current_date then sold_price end as sold_price,
                case when closing_date <= current_date then closing_date::text end as closing_date
         from listings where postal_code = $1 and street_number = $2 and feed = $3 and board = $4 and transaction_type = 'sale'
           and case when $4 = 'DEMO' then id = any (select unnest(w.listing_ids) from demo_workspace w where w.org_id = $5)
                    else coalesce(raw->>'demo', 'false') = 'false' end
         order by modified_at desc nulls last, id`, [postalCode, streetNumber, feed, board, orgId]);
      return rows.map((r): FeedListing => ({
        id: r.id, streetNumber: r.street_number, streetName: r.street_name, unit: r.unit, postalCode: r.postal_code,
        propertyType: r.property_type, beds: r.beds, baths: r.baths === null ? null : Number(r.baths), sqft: r.sqft,
        latitude: r.latitude === null ? null : Number(r.latitude), longitude: r.longitude === null ? null : Number(r.longitude),
        status: r.status, soldPrice: r.sold_price === null ? null : Number(r.sold_price), closingDate: r.closing_date,
      }));
    },
    async soldsNear(lat, lng, type, months) {
      if (!board) return [];
      // ~3 km box first (index-friendly), exact distance is done in core.
      const d = 0.03;
      const { rows } = await db.query(
        `select sold_price, closing_date::text, latitude, longitude, property_type, sqft, beds from listings
         where status = 'sold' and transaction_type = 'sale' and property_type = $1
           and closing_date between current_date - make_interval(months => $2) and current_date
           and latitude between $3 and $4 and longitude between $5 and $6 and sold_price > 0
           and feed = $7 and board = $8
           and case when $8 = 'DEMO' then id = any (select unnest(w.listing_ids) from demo_workspace w where w.org_id = $9)
                    else coalesce(raw->>'demo', 'false') = 'false' end`,
        [type, months, lat - d, lat + d, lng - d * 1.4, lng + d * 1.4, feed, board, orgId]);
      return rows.map((r): CompSale => ({
        soldPrice: Number(r.sold_price), closingDate: r.closing_date, latitude: Number(r.latitude), longitude: Number(r.longitude),
        propertyType: r.property_type, sqft: r.sqft, beds: r.beds,
      }));
    },
  };
}

export async function runResolveHomes(db: pg.Pool, deps?: HomeDeps): Promise<number> {
  const client = await db.connect();
  let rows: QueueRow[];
  try {
    await client.query('begin');
    ({ rows } = await client.query<QueueRow>(
      `select q.*, case when org.is_demo then 'DEMO'
                         when c.assigned_user_id is not null and org_has_feed(q.org_id, 'dla', c.assigned_user_id) and exists (
                           select 1 from board_agreements b
                           where b.org_id = q.org_id and b.feed = 'dla' and b.status = 'approved'
                             and lower(b.board) in ('proptx', 'trreb')
                             and (b.expires_at is null or b.expires_at >= current_date)
                             and (b.scope = 'brokerage' or b.user_id = c.assigned_user_id)
                         ) then 'TRREB' end as data_board
       from home_resolution_queue q join contacts c on c.id = q.contact_id and c.org_id = q.org_id
       join organizations org on org.id = q.org_id
       where q.status = 'pending' and c.status = 'active' and c.merged_into is null and org.suspended_at is null
       order by q.created_at, q.id limit $1 for update of q skip locked`, [BATCH]));
    await client.query(`update home_resolution_queue set attempts = attempts + 1, updated_at = now() where id = any($1)`, [rows.map((r) => r.id)]);
    await client.query('commit');
  } catch (e) { await client.query('rollback'); throw e; } finally { client.release(); }

  const asOf = toISODate(new Date());
  for (const q of rows) {
    try {
      const own = (await db.query<{ key: string; value: unknown }>(
        `select f.key, f.value from owner_facts f join ownerships o on o.property_id = f.property_id and o.contact_id = f.contact_id
         where f.contact_id = $1 and o.org_id = $2 and f.org_id = o.org_id and o.ended_at is null`, [q.contact_id, q.org_id])).rows;
      const ownerFacts: Record<string, unknown> = {};
      for (const f of own) {
        if (f.key === 'homeType') ownerFacts.propertyType = f.value === 'condo' ? 'condo_apt' : f.value;
        else if (['beds', 'baths', 'sqft'].includes(f.key)) ownerFacts[f.key] = Number(f.value);
      }
      const r = await resolveHome({ line: q.address_line, ...(q.unit ? { unit: q.unit } : {}), ...(q.city ? { city: q.city } : {}),
        ...(q.province ? { province: q.province } : {}), ...(q.postal_code ? { postalCode: q.postal_code } : {}) },
        deps ?? makeDeps(db, { orgId: q.org_id, board: q.data_board }), asOf, ownerFacts);
      await save(db, q, r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db.query(
        `update home_resolution_queue set status = case when attempts >= $2 then 'failed' else 'pending' end, last_error = $3, updated_at = now() where id = $1`,
        [q.id, MAX_ATTEMPTS, msg.slice(0, 500)]);
    }
  }
  return rows.length;
}

async function save(db: pg.Pool, q: QueueRow, r: Awaited<ReturnType<typeof resolveHome>>) {
  if (r.status === 'address_not_found' || !r.geocoded || !r.address) {
    await db.query(`update home_resolution_queue set status = 'not_found', result = $2, updated_at = now() where id = $1`, [q.id, JSON.stringify({ status: r.status })]);
    return;
  }
  const g = r.geocoded;
  const c = await db.connect();
  try {
    await c.query('begin');
    const prop = await c.query<{ id: string }>(
      `insert into properties (address_line, unit, city, province, postal_code, latitude, longitude, property_type, beds, baths, sqft, google_place_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       on conflict (google_place_id, coalesce(unit, '')) where google_place_id is not null
       do update set property_type = coalesce(excluded.property_type, properties.property_type),
                     beds = coalesce(excluded.beds, properties.beds), baths = coalesce(excluded.baths, properties.baths),
                     sqft = coalesce(excluded.sqft, properties.sqft)
       returning id`,
      [`${r.address.streetNumber} ${r.address.streetName}`, r.address.unit, g.city, g.province, g.postalCode, g.latitude, g.longitude,
       r.facts.propertyType ?? null, r.facts.beds ?? null, r.facts.baths ?? null, r.facts.sqft ?? null, g.placeId]);
    const propertyId = prop.rows[0]!.id;
    const boardClosing = r.status === 'matched' ? r.facts.lastSoldOn : null;
    const boardPrice = r.status === 'matched' ? r.facts.lastSoldPrice : null;
    await c.query(
      `insert into ownerships (org_id, contact_id, property_id, closing_date, purchase_price, closing_date_source, purchase_price_source)
       select $1,$2,$3,$4,$5,$6,$7 where not exists (
         select 1 from ownerships where org_id = $1 and contact_id = $2 and property_id = $3)`,
      [q.org_id, q.contact_id, propertyId, q.closing_date ?? boardClosing ?? null, q.purchase_price ?? boardPrice ?? null,
        q.closing_date != null ? 'agent_provided' : boardClosing != null ? 'board_sale' : 'unknown',
        q.purchase_price != null ? 'agent_provided' : boardPrice != null ? 'board_sale' : 'unknown']);
    if (r.listingId && r.matchScore !== undefined) {
      await c.query(
        `insert into property_matches (property_id, listing_id, score, decision) values ($1,$2,$3,$4) on conflict do nothing`,
        [propertyId, r.listingId, r.matchScore, r.status === 'matched' ? 'auto_match' : 'review']);
    }
    if (r.valuation) {
      const v = r.valuation;
      await c.query(
        `insert into valuations (property_id, as_of, method, provider, low, mid, high, confidence_score, inputs)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [propertyId, v.asOf, v.method, v.provider, v.low, v.mid, v.high, v.confidenceScore, JSON.stringify({ ...v.inputs, compsUsed: r.compsUsed })]);
    }
    await c.query(`update home_resolution_queue set status = $2, result = $3, updated_at = now() where id = $1`,
      [q.id, r.status === 'needs_review' ? 'needs_review' : 'done', JSON.stringify({ status: r.status, propertyId, valued: !!r.valuation })]);
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
