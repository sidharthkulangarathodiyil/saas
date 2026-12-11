import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeInsights, nextYearly } from '../src/insights/home.ts';

test('gain since purchase, equity, renewal and nearby sales become plain sentences', () => {
  const r = homeInsights({ firstName: 'Priya', purchasePrice: 800000, closingDate: '2019-06-01', valueMid: 1000000, equityMid: 450000,
    renewalMonth: '2027-03-01', nearbySold: [{ price: 1100000, date: '2026-11-01', distanceM: 400 }, { price: 950000, date: '2026-10-01', distanceM: 2500 }] }, '2026-12-11');
  assert.equal(r[0]!.text, 'Up about $200K (25%) since Priya bought 8 years ago.');
  assert.match(r[1]!.text, /\$450K/);
  assert.match(r[2]!.text, /renews in 3 months/);
  assert.match(r[3]!.text, /^1 similar home sold within 1 km recently, the highest at \$1,100K\.$/);
});
test('engagement insight', () => {
  assert.match(homeInsights({ firstName: 'A', opensLast30: 4 }, '2026-12-11')[0]!.text, /4 times/);
  assert.match(homeInsights({ firstName: 'A', lastOpenedDaysAgo: 0 }, '2026-12-11')[0]!.text, /today/);
});
test('next yearly date handles today, next year and Feb 29', () => {
  assert.deepEqual(nextYearly('1980-12-11', '2026-12-11'), { on: '2026-12-11', days: 0, years: 46 });
  assert.equal(nextYearly('2015-12-01', '2026-12-11').on, '2027-12-01');
  assert.equal(nextYearly('2000-02-29', '2027-01-10').on, '2027-02-28');
  assert.equal(nextYearly('2019-06-01', '2026-12-11').years, 8);
});
