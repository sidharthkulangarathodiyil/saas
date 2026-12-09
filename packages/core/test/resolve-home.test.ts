import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveHome, type HomeDeps, type FeedListing } from '../src/homes/resolve.js';
import type { CompSale } from '../src/valuation/comps.js';

const G = { placeId: 'p1', latitude: 43.4475, longitude: -79.6676, postalCode: 'L6J 1H4', city: 'Oakville', province: 'ON', formatted: '214 Lakeshore Rd E, Oakville' };
const L = (o: Partial<FeedListing>): FeedListing => ({ id: 'l1', streetNumber: '214', streetName: 'LAKESHORE RD E', unit: null, postalCode: 'L6J 1H4',
  propertyType: 'semi', beds: 3, baths: 2, sqft: 1600, latitude: 43.4475, longitude: -79.6676, status: 'sold', soldPrice: 968000, closingDate: '2019-06-14', ...o });
const sales: CompSale[] = Array.from({ length: 8 }, (_, i) => ({
  soldPrice: 1_400_000 + i * 20_000, closingDate: '2026-09-01', latitude: 43.4475 + i * 0.001, longitude: -79.6676,
  propertyType: 'semi', sqft: 1600, beds: 3 }));

const deps = (listings: FeedListing[], geo = G): HomeDeps => ({
  geocode: async () => geo, listingsAt: async () => listings, soldsNear: async () => sales,
});

test('resolve: confident match fills facts from the feed and values from comps', async () => {
  const r = await resolveHome({ line: '214 Lakeshore Road East', city: 'Oakville', province: 'ON' }, deps([L({})]), '2026-12-07');
  assert.equal(r.status, 'matched');
  assert.equal(r.facts.beds, 3); assert.equal(r.facts.lastSoldPrice, 968000);
  assert.ok(r.valuation && r.valuation.low < r.valuation.mid && r.valuation.mid < r.valuation.high);
  assert.ok(r.compsUsed >= 3);
});

test('resolve: no feed record → no facts, no value (owner gets asked)', async () => {
  const r = await resolveHome({ line: '9 Oriole Cres' }, deps([]), '2026-12-07');
  assert.equal(r.status, 'no_feed_match');
  assert.equal(r.valuation, null);
});

test('resolve: unknown address stops early', async () => {
  const r = await resolveHome({ line: 'nowhere' }, { ...deps([]), geocode: async () => null }, '2026-12-07');
  assert.equal(r.status, 'address_not_found');
});

test('resolve: condo unit mismatch is not a confident match', async () => {
  const r = await resolveHome({ line: '88 Harbour St', unit: '1204' }, deps([L({ streetNumber: '88', streetName: 'HARBOUR ST', unit: '305', postalCode: 'L6J 1H4', propertyType: 'condo' })]), '2026-12-07');
  assert.notEqual(r.status, 'matched');
  assert.equal(r.facts.propertyType, undefined);
});

test('resolve: owner answers override feed facts and allow a value without a feed match', async () => {
  const r = await resolveHome({ line: '9 Oriole Cres' }, deps([]), '2026-12-07', { propertyType: 'semi', beds: 4 });
  assert.equal(r.status, 'no_feed_match');
  assert.equal(r.facts.beds, 4);
  assert.ok(r.valuation, 'owner-supplied type lets us value from comps');
  const m = await resolveHome({ line: '214 Lakeshore Road East' }, deps([L({})]), '2026-12-07', { beds: 4 });
  assert.equal(m.facts.beds, 4); assert.equal(m.facts.baths, 2);
});
