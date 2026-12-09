import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstPageUrl, advanceCursor, START_CURSOR } from '../src/feeds/sync.js';

test('feed sync: first page filter, order and tie-break', () => {
  const u = new URL(firstPageUrl('https://query.ampre.ca/odata/', START_CURSOR, 200));
  assert.equal(u.pathname, '/odata/Property');
  assert.equal(u.searchParams.get('$filter'), 'ModificationTimestamp gt 1970-01-01T00:00:00Z');
  assert.equal(u.searchParams.get('$orderby'), 'ModificationTimestamp asc,ListingKey asc');
  assert.equal(u.searchParams.get('$top'), '200');
  const c = advanceCursor(START_CURSOR, [{ ModificationTimestamp: '2026-12-01T10:00:00Z', ListingKey: 'W1' }, { ModificationTimestamp: '2026-12-01T10:00:00Z', ListingKey: "W'9" }]);
  assert.deepEqual(c, { modifiedSince: '2026-12-01T10:00:00Z', lastKey: "W'9" });
  assert.match(new URL(firstPageUrl('https://x/odata', c)).searchParams.get('$filter')!, /ListingKey gt 'W''9'/);
  assert.deepEqual(advanceCursor(c, []), c);
});
