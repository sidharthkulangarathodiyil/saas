/**
 * Incremental RESO Web API (OData) sync: request pages of records changed since the last cursor,
 * oldest first, and advance the cursor only after a page is saved. Safe to stop and restart at any time.
 */
export interface SyncCursor { modifiedSince: string; lastKey: string | null }

export const START_CURSOR: SyncCursor = { modifiedSince: '1970-01-01T00:00:00Z', lastKey: null };

const SELECT = [
  'ListingKey', 'StandardStatus', 'MlsStatus', 'ListPrice', 'ClosePrice', 'CloseDate', 'PurchaseContractDate',
  'ListingContractDate', 'ExpirationDate', 'OffMarketDate', 'ModificationTimestamp', 'UnparsedAddress', 'StreetNumber',
  'StreetName', 'StreetSuffix', 'StreetDirSuffix', 'UnitNumber', 'City', 'StateOrProvince', 'PostalCode', 'PropertySubType',
  'PropertyType', 'TransactionType', 'BedroomsTotal', 'BathroomsTotalInteger', 'LivingArea', 'Latitude', 'Longitude', 'ListOfficeName',
];

/**
 * First page URL. Ties on ModificationTimestamp are broken by ListingKey, so a page boundary
 * that falls inside a burst of identical timestamps never skips or repeats records.
 */
export function firstPageUrl(base: string, c: SyncCursor, top = 500): string {
  const u = new URL(base.replace(/\/$/, '') + '/Property');
  const ts = c.modifiedSince;
  const filter = c.lastKey
    ? `(ModificationTimestamp gt ${ts}) or (ModificationTimestamp eq ${ts} and ListingKey gt '${c.lastKey.replace(/'/g, "''")}')`
    : `ModificationTimestamp gt ${ts}`;
  u.searchParams.set('$filter', filter);
  u.searchParams.set('$orderby', 'ModificationTimestamp asc,ListingKey asc');
  u.searchParams.set('$top', String(top));
  u.searchParams.set('$select', SELECT.join(','));
  return u.toString();
}

/** Cursor after a saved page: the last record's timestamp and key. */
export function advanceCursor(c: SyncCursor, page: Array<{ ModificationTimestamp?: string; ListingKey?: string }>): SyncCursor {
  const last = page[page.length - 1];
  if (!last?.ModificationTimestamp || !last.ListingKey) return c;
  return { modifiedSince: last.ModificationTimestamp, lastKey: last.ListingKey };
}
