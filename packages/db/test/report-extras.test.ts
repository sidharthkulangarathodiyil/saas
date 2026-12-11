import assert from 'node:assert/strict';
import test from 'node:test';
import type pg from 'pg';
import { loadReportExtras } from '../src/report-extras.js';

const fixture = { price: '540000', closing: '2020-05-01', eq: '100000', renewal: '2027-04-01', birthday: null,
  agent: 'assigned-user', homeownerVow: true, lat: 43.8, lng: -79.2, ptype: 'detached' };
const sold = { address: '10 Example Rd', price: '800000', date: '2026-10-20', distance: 200 };
const scope = { orgId: 'org', propertyId: 'verified-property', canSeeBoard: true };

function stub(rowsByCall: unknown[][]) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db = { query: async (sql: string, params: unknown[]) => {
    calls.push({ sql, params });
    const rows = rowsByCall.shift();
    assert.ok(rows, 'an unexpected query ran');
    return { rows };
  } } as unknown as pg.Pool;
  return { db, calls };
}

test('extras are looked up by contact, tenant, and the verified property', async () => {
  const { db, calls } = stub([[]]);
  const extras = await loadReportExtras(db, 'contact', scope);
  assert.deepEqual(calls[0]?.params, ['contact', 'org', 'verified-property']);
  assert.deepEqual(extras, { purchase: null, equityMid: null, renewalMonth: null, nearbySold: [], birthday: null });
});

test('closed homeowner and caller gates never query sold listings', async () => {
  for (const [row, canSeeBoard] of [[fixture, false], [{ ...fixture, homeownerVow: false }, true]] as const) {
    const { db, calls } = stub([[row]]);
    const extras = await loadReportExtras(db, 'contact', { ...scope, canSeeBoard });
    assert.equal(calls.length, 1);
    assert.deepEqual(extras.nearbySold, []);
  }
});

test('sold lookup uses the same tenant and assigned agent through the scoped sales function', async () => {
  const { db, calls } = stub([[fixture], [sold]]);
  const extras = await loadReportExtras(db, 'contact', scope);
  assert.match(calls[1]!.sql, /from comparable_sales/);
  assert.deepEqual(calls[1]!.params, ['org', 'assigned-user', 43.8, -79.2, 'detached']);
  assert.deepEqual(extras.purchase, { price: 540000, year: 2020, date: '2020-05-01' });
  assert.deepEqual(extras.nearbySold, [{ address: '10 Example Rd', price: 800000, date: '2026-10-20', distanceM: 200 }]);
});
