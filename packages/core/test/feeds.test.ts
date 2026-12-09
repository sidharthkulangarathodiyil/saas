import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canShow, canShowDerived, DEFAULT_IDX_POLICY, DEFAULT_VOW_POLICY, type FeedPolicy } from '../src/feeds/policy.js';
import { mapResoRecord, mapStatus } from '../src/feeds/reso.js';
import { reconcileOwnership } from '../src/feeds/ownership.js';
import { alertPriority, diffListing } from '../src/feeds/events.js';
import { matchAddresses, normalizeParts, parseAddressLine } from '../src/address/match.js';
import { compsValuation, haversineKm, type CompSale } from '../src/valuation/comps.js';
import { pickBestValuation, type Valuation } from '../src/valuation/types.js';

test('feed policy: VOW sold data never reaches email by default; derived data takes strictest source', () => {
  assert.equal(canShow(DEFAULT_VOW_POLICY, 'sold', 'vow_portal').allowed, true);
  assert.equal(canShow(DEFAULT_VOW_POLICY, 'sold', 'email').allowed, false);
  assert.equal(canShow(DEFAULT_VOW_POLICY, 'sold', 'public_web').allowed, false);
  assert.equal(canShow(DEFAULT_IDX_POLICY, 'active_listing', 'public_web').allowed, true);
  const loosened: FeedPolicy = { ...DEFAULT_VOW_POLICY, allowed: { ...DEFAULT_VOW_POLICY.allowed, derived_value: ['email', 'vow_portal'] }, basis: 'Clause 4.2 (example)' };
  assert.equal(canShow(loosened, 'derived_value', 'email').allowed, true);
  assert.equal(canShowDerived([{ policy: loosened, dataClass: 'derived_value' }, { policy: DEFAULT_VOW_POLICY, dataClass: 'sold' }], 'email').allowed, false);
});

test('RESO mapping: statuses, closing date fallback, property type', () => {
  assert.equal(mapStatus('Closed'), 'sold');
  assert.equal(mapStatus(undefined, 'Expired'), 'expired');
  const sold = mapResoRecord({ ListingKey: 'W1', StandardStatus: 'Closed', ClosePrice: 1_050_000, PurchaseContractDate: '2026-03-01', PropertySubType: 'Semi-Detached', StreetNumber: '12', StreetName: 'Maple', StreetSuffix: 'Ave', PostalCode: 'm6h1a1' }, 'vow')!;
  assert.equal(sold.closingDate, '2026-04-30');
  assert.equal(sold.closingDateSource, 'firm_date_plus_offset');
  assert.equal(sold.propertyType, 'semi');
  const withClose = mapResoRecord({ ListingKey: 'W2', StandardStatus: 'Closed', CloseDate: '2026-05-15T00:00:00Z' }, 'vow')!;
  assert.equal(withClose.closingDate, '2026-05-15');
  assert.equal(mapResoRecord({ StandardStatus: 'Active' }, 'idx'), null);
});

test('address parsing handles Canadian unit formats and suffixes', () => {
  const a = parseAddressLine('4-12 Maple Avenue', 'M6H 1A1')!;
  assert.deepEqual(a, { streetNumber: '12', streetName: 'MAPLE AVE', unit: '4', postalCode: 'M6H 1A1' });
  assert.equal(parseAddressLine('#1203 - 88 Harbour Street', 'M5J0C3')!.unit, '1203');
  assert.equal(parseAddressLine('88 Harbour St Unit 1203', 'M5J0C3')!.streetName, 'HARBOUR ST');
  const b = normalizeParts('12', 'Maple Ave', '4', 'm6h1a1');
  assert.equal(matchAddresses(a, b).decision, 'auto_match');
  assert.equal(matchAddresses(a, { ...b, unit: '5' }).decision, 'no_match');
  assert.equal(matchAddresses(a, { ...b, unit: null }).decision, 'review');
  assert.equal(matchAddresses(a, { ...b, postalCode: 'M6H 1A2' }).decision, 'no_match');
});

test('ownership: confirm, fill, and detect a later sale (client moved)', () => {
  const sales = [
    { closingDate: '2019-06-28', closingDateSource: 'close_date' as const, soldPrice: 780_000 },
    { closingDate: '2025-08-15', closingDateSource: 'close_date' as const, soldPrice: 1_020_000 },
  ];
  const confirmed = reconcileOwnership({ agentClosingDate: '2019-07-02', sales });
  assert.equal(confirmed.source, 'agent_confirmed_by_feed');
  assert.equal(confirmed.purchasePrice, 780_000);
  assert.equal(confirmed.possiblyMoved, true);
  assert.equal(confirmed.laterSaleDate, '2025-08-15');
  const filled = reconcileOwnership({ sales: sales.slice(0, 1) });
  assert.equal(filled.closingDate, '2019-06-28');
  assert.equal(filled.confidence, 'medium');
  assert.equal(reconcileOwnership({ sales: [] }).source, 'none');
});

test('listing events and alert priority', () => {
  const base = mapResoRecord({ ListingKey: 'L1', StandardStatus: 'Active', ListPrice: 999_000, ListingContractDate: '2026-11-01', ListOfficeName: 'Other Realty' }, 'idx')!;
  const [listed] = diffListing(null, base, ['My Realty']);
  assert.equal(listed!.type, 'listed');
  assert.equal(alertPriority(listed!), 'medium');
  const expired = { ...base, status: 'expired' as const, offMarketDate: '2027-02-01' };
  const [exp] = diffListing(base, expired, ['My Realty']);
  assert.equal(exp!.type, 'expired');
  assert.equal(alertPriority(exp!), 'high');
  const cut = diffListing(base, { ...base, listPrice: 949_000 });
  assert.equal(cut[0]!.type, 'price_change');
  const relisted = diffListing(expired, base);
  assert.equal(relisted[0]!.type, 'relisted');
});

test('comparable sales: widening stages, price per sqft, range, confidence', () => {
  assert.ok(Math.abs(haversineKm(43.65, -79.38, 43.66, -79.38) - 1.112) < 0.01);
  const subject = { latitude: 43.65, longitude: -79.4, propertyType: 'semi', sqft: 1500, beds: 3 };
  const mk = (price: number, sqft: number, dLat: number, date: string): CompSale =>
    ({ soldPrice: price, closingDate: date, latitude: 43.65 + dLat, longitude: -79.4, propertyType: 'semi', sqft, beds: 3 });
  const sales = [
    mk(1_000_000, 1500, 0.001, '2026-10-01'), mk(1_040_000, 1550, 0.002, '2026-09-01'),
    mk(960_000, 1450, 0.003, '2026-08-15'), mk(1_020_000, 1520, 0.004, '2026-07-01'),
    mk(990_000, 1480, 0.012, '2026-03-01'), // ~1.3 km, older: only in later stages
    { ...mk(3_000_000, 3000, 0.001, '2026-10-01'), propertyType: 'detached' }, // excluded by type
  ];
  const r = compsValuation({ subject, sales, asOf: '2026-12-04' });
  assert.equal(r.compsUsed, 4);
  assert.deepEqual(r.stage, { radiusKm: 0.5, months: 6 });
  const v = r.valuation!;
  assert.ok(v.mid > 980_000 && v.mid < 1_020_000, `mid ${v.mid}`);
  assert.ok(v.low < v.mid && v.mid < v.high);
  assert.equal(v.method, 'comparable_sales');
  assert.equal(compsValuation({ subject, sales: sales.slice(0, 2), asOf: '2026-12-04' }).valuation, null);
});

test('valuation priority with confidence-gated comps', () => {
  const base = { low: 1, mid: 2, high: 3, asOf: '2026-12-01', provider: 'x', inputs: {} };
  const strong: Valuation = { ...base, method: 'comparable_sales', confidenceScore: 0.8 };
  const weak: Valuation = { ...base, method: 'comparable_sales', confidenceScore: 0.3 };
  const avm: Valuation = { ...base, method: 'licensed_avm', confidenceScore: 0.7 };
  const idx: Valuation = { ...base, method: 'index_adjusted', confidenceScore: 0.5 };
  assert.equal(pickBestValuation([avm, strong])?.confidenceScore, 0.8);
  assert.equal(pickBestValuation([avm, weak])?.method, 'licensed_avm');
  assert.equal(pickBestValuation([weak, idx])?.method, 'comparable_sales');
});

import { buildMultiSourceView } from '../src/valuation/sources.js';

test('multi-source view: licensed sources combined; homeowner entries shown but never mixed in', () => {
  const base = { asOf: '2026-12-01', provider: 'x', inputs: {}, confidenceScore: 0.8 };
  const view = buildMultiSourceView(
    [
      { ...base, method: 'comparable_sales', low: 950_000, mid: 1_000_000, high: 1_050_000 },
      { ...base, method: 'licensed_avm', low: 990_000, mid: 1_040_000, high: 1_090_000 },
      { ...base, method: 'agent_cma', low: 1_000_000, mid: 1_020_000, high: 1_040_000 },
    ],
    [{ label: 'Website estimate I saw', amount: 1_300_000, reportedOn: '2026-11-20' }],
  );
  assert.equal(view.primary?.method, 'agent_cma');
  assert.equal(view.lines.length, 4);
  assert.equal(view.consensusLow, 1_000_000);
  assert.equal(view.consensusHigh, 1_040_000);
  assert.equal(view.sourcesAgree, true);
  assert.equal(view.lines.at(-1)!.kind, 'homeowner_reported');
});
