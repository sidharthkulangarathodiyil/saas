import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compsValuation, whyComp, compStrength, type CompSale } from '../src/valuation/comps.js';

const subject = { latitude: 43.67, longitude: -79.35, propertyType: 'semi', sqft: 1700, beds: 3 };
const sale = (dLat: number, price: number, date: string, sqft: number, beds = 3): CompSale =>
  ({ soldPrice: price, closingDate: date as CompSale['closingDate'], latitude: 43.67 + dLat, longitude: -79.35, propertyType: 'semi', sqft, beds });

test('valuation report: comps come back with distance, age and weight, strongest first', () => {
  const sales = [sale(0.001, 1_500_000, '2026-11-01', 1700), sale(0.004, 1_450_000, '2026-08-01', 1650), sale(0.002, 1_550_000, '2026-10-01', 1750),
    sale(0.003, 1_400_000, '2026-07-01', 1600), { ...sale(0.001, 900_000, '2026-11-01', 900), propertyType: 'condo_apt' }];
  const r = compsValuation({ subject, sales, asOf: '2026-12-04' });
  assert.ok(r.valuation);
  assert.equal(r.comps.length, 4);                               // the condo is not a comparable
  assert.ok(!r.comps.some((c) => c.index === 4));
  assert.equal(r.comps[0]!.index, 0);                            // closest, newest, same size
  assert.ok(r.comps.every((c, i, a) => i === 0 || a[i - 1]!.weight >= c.weight));
  assert.ok(r.comps[0]!.km < 0.2);
});

test('valuation report: why a sale was picked, from facts only', () => {
  assert.equal(whyComp({ streetName: 'Booth Ave', beds: 3, sqft: 1700 }, { streetName: 'Booth Avenue', beds: 3, sqft: 1710 }, 0.08, 2),
    'Same street · Next door · sold 2 months ago · 3 beds, like this home · about the same size');
  assert.equal(whyComp({ streetName: 'Booth Ave', beds: 3, sqft: 1700 }, { streetName: 'Logan Ave', beds: 4, sqft: 2000 }, 1.24, 1),
    '1.2 km away · sold 1 month ago · 4 beds vs 3 · 2,000 sq ft vs 1,700');
  assert.equal(compStrength(1, 1), 'strong');
  assert.equal(compStrength(0.5, 1), 'good');
  assert.equal(compStrength(0.1, 1), 'weak');
});
