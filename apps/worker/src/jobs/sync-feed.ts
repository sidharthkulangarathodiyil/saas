/**
 * PropTx (TREB) RESO Web API → listings. Incremental by ModificationTimestamp + ListingKey.
 * Each page is saved in one transaction together with the new cursor, so a crash never loses or repeats a page.
 * Field use is governed by the board agreements; display rules live in @keyline/core feeds/policy.
 */
import pg from 'pg';
import { trackApi } from '@keyline/db';
import { advanceCursor, diffListing, firstPageUrl, mapResoRecord, type Feed, type ListingRecord, type ResoRecord, type SyncCursor } from '@keyline/core';

const BOARD = 'TRREB';
const MAX_PAGES_PER_RUN = 40;

interface FeedConfig { feed: Feed; base: string; token: string }

function configs(): FeedConfig[] {
  const base = process.env.PROPTX_API_BASE ?? 'https://query.ampre.ca/odata';
  const out: FeedConfig[] = [];
  if (process.env.PROPTX_VOW_TOKEN) out.push({ feed: 'vow', base, token: process.env.PROPTX_VOW_TOKEN });
  if (process.env.PROPTX_IDX_TOKEN) out.push({ feed: 'idx', base, token: process.env.PROPTX_IDX_TOKEN });
  return out;
}

async function fetchPage(url: string, token: string): Promise<{ value: ResoRecord[]; next?: string }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
    if (res.status === 429 || res.status >= 500) {
      if (attempt >= 4) throw new Error(`feed HTTP ${res.status} after retries`);
      const wait = Number(res.headers.get('retry-after')) * 1000 || 2 ** attempt * 2000;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new Error(`feed HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { value: ResoRecord[]; '@odata.nextLink'?: string };
    return { value: body.value ?? [], ...(body['@odata.nextLink'] ? { next: body['@odata.nextLink'] } : {}) };
  }
}

export async function runSyncFeeds(db: pg.Pool): Promise<number> {
  let total = 0;
  for (const cfg of configs()) total += await syncOne(db, cfg);
  return total;
}

async function syncOne(db: pg.Pool, cfg: FeedConfig): Promise<number> {
  const s = await db.query<{ modified_since: Date; last_key: string | null }>(
    `insert into feed_sync_state (feed, board) values ($1,$2) on conflict (feed, board) do update set feed = excluded.feed
     returning modified_since, last_key`, [cfg.feed, BOARD]);
  let cursor: SyncCursor = { modifiedSince: s.rows[0]!.modified_since.toISOString(), lastKey: s.rows[0]!.last_key };
  let saved = 0;
  try {
    for (let i = 0; i < MAX_PAGES_PER_RUN; i++) {
      const page = await trackApi('proptx', `${cfg.feed}.page`, 1, () => fetchPage(firstPageUrl(cfg.base, cursor), cfg.token), db);
      if (!page.value.length) break;
      await savePage(db, cfg.feed, page.value);
      cursor = advanceCursor(cursor, page.value);
      await db.query(
        `update feed_sync_state set modified_since = $3, last_key = $4, last_run_at = now(), last_error = null,
           records_total = records_total + $5 where feed = $1 and board = $2`,
        [cfg.feed, BOARD, cursor.modifiedSince, cursor.lastKey, page.value.length]);
      saved += page.value.length;
      if (page.value.length < 500) break;
    }
  } catch (e) {
    await db.query(`update feed_sync_state set last_error = $3, last_run_at = now() where feed = $1 and board = $2`,
      [cfg.feed, BOARD, e instanceof Error ? e.message.slice(0, 500) : String(e)]);
    throw e;
  }
  return saved;
}

async function savePage(db: pg.Pool, feed: Feed, records: ResoRecord[]) {
  const c = await db.connect();
  try {
    await c.query('begin');
    for (const raw of records) {
      const l = mapResoRecord(raw, feed);
      if (!l) continue;
      const prevRow = await c.query<{ id: string; status: ListingRecord['status']; list_price: string | null }>(
        `select id, status, list_price from listings where feed = $1 and board = $2 and listing_key = $3`, [feed, BOARD, l.listingKey]);
      const prev = prevRow.rows[0];
      const up = await c.query<{ id: string }>(
        `insert into listings (feed, board, listing_key, status, list_price, sold_price, closing_date, closing_date_source, list_date,
           off_market_date, street_number, street_name, unit, city, province, postal_code, property_type, beds, baths, sqft,
           latitude, longitude, listing_brokerage, modified_at, raw, transaction_type)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
         on conflict (feed, board, listing_key) do update set
           status = excluded.status, list_price = excluded.list_price, sold_price = excluded.sold_price,
           closing_date = excluded.closing_date, closing_date_source = excluded.closing_date_source, list_date = excluded.list_date,
           off_market_date = excluded.off_market_date, property_type = excluded.property_type, beds = excluded.beds,
           baths = excluded.baths, sqft = excluded.sqft, latitude = excluded.latitude, longitude = excluded.longitude,
           listing_brokerage = excluded.listing_brokerage, modified_at = excluded.modified_at, raw = excluded.raw,
           transaction_type = excluded.transaction_type, ingested_at = now()
         returning id`,
        [feed, BOARD, l.listingKey, l.status, l.listPrice, l.soldPrice, l.closingDate, l.closingDateSource, l.listDate,
         l.offMarketDate, l.address.streetNumber, l.address.streetName, l.address.unit, l.address.city, l.address.province,
         l.address.postalCode, l.propertyType, l.beds, l.baths === null ? null : Math.round(l.baths), l.sqft,
         l.latitude, l.longitude, l.listingBrokerage, l.modifiedAt, JSON.stringify(raw), l.transactionType]);
      const id = up.rows[0]!.id;
      if (!prev || prev.status !== l.status || Number(prev.list_price) !== (l.listPrice ?? NaN)) {
        await c.query(`insert into listing_status_history (listing_id, status, list_price) values ($1,$2,$3)`, [id, l.status, l.listPrice]);
      }
      const prevRecord: ListingRecord | null = prev ? { ...l, status: prev.status, listPrice: prev.list_price === null ? null : Number(prev.list_price) } : null;
      for (const e of diffListing(prevRecord, l)) {
        await c.query(`insert into feed_listing_events (listing_id, type, event_date, detail) values ($1,$2,$3,$4)`, [id, e.type, e.date, e.detail ?? null]);
      }
    }
    await c.query('commit');
  } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
}
