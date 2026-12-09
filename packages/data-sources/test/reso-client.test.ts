import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildInitialUrl, syncIncremental, type FetchFn, type ResoClientConfig } from '../src/reso-client.js';

test('incremental sync follows paging, retries 429, maps and tracks watermark', async () => {
  const pages: Record<string, { status: number; body?: unknown }[]> = {};
  const calls: string[] = [];
  const page1 = { value: [
    { ListingKey: 'A', StandardStatus: 'Active', ListPrice: 900000, ModificationTimestamp: '2026-12-01T10:00:00Z' },
    { StandardStatus: 'Active', ModificationTimestamp: '2026-12-01T10:01:00Z' }, // no key -> skipped
  ], '@odata.nextLink': 'https://feed.test/odata/Property?page=2' };
  const page2 = { value: [{ ListingKey: 'B', StandardStatus: 'Closed', ClosePrice: 1000000, CloseDate: '2026-11-30', ModificationTimestamp: '2026-12-02T09:00:00Z' }] };

  let first = true;
  const fetchFn: FetchFn = async (url) => {
    calls.push(url);
    if (url.includes('page=2')) return { ok: true, status: 200, json: async () => page2 };
    if (first) { first = false; return { ok: false, status: 429, json: async () => ({}) }; }
    return { ok: true, status: 200, json: async () => page1 };
  };
  void pages;

  const cfg: ResoClientConfig = { feed: 'vow', baseUrl: 'https://feed.test/odata/', resource: 'Property', getAccessToken: async () => 't', fetchFn, maxRetries: 2 };
  const sunk: string[] = [];
  const r = await syncIncremental(cfg, '2026-11-30T00:00:00Z', async (p) => { sunk.push(...p.map((x) => x.listingKey)); });

  assert.deepEqual(sunk, ['A', 'B']);
  assert.equal(r.fetched, 3);
  assert.equal(r.skipped, 1);
  assert.equal(r.highWatermark, '2026-12-02T09:00:00Z');
  assert.equal(calls.length, 3); // 429, retry, page 2
  assert.ok(buildInitialUrl(cfg, null).startsWith('https://feed.test/odata/Property?'));
  assert.equal(new URL(calls[0]!).searchParams.get('$filter'), 'ModificationTimestamp gt 2026-11-30T00:00:00Z');
});
