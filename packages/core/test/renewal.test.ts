import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateNextRenewal } from '../src/renewal/estimate.js';
import { addMonths, monthsBetween, parseISODate, toISODate } from '../src/dates.js';

test('date helpers clamp month ends', () => {
  assert.equal(toISODate(addMonths(parseISODate('2024-01-31'), 1)), '2024-02-29');
  assert.equal(toISODate(addMonths(parseISODate('2023-01-31'), 1)), '2023-02-28');
  assert.equal(monthsBetween(parseISODate('2022-03-15'), parseISODate('2022-09-14')), 5);
  assert.equal(monthsBetween(parseISODate('2022-03-15'), parseISODate('2022-09-15')), 6);
  assert.throws(() => parseISODate('2023-02-30'));
});

test('first-term estimate is medium confidence', () => {
  const r = estimateNextRenewal({ asOf: '2026-12-04', closingDate: '2022-04-29' });
  assert.equal(r.renewalMonth, '2027-04');
  assert.equal(r.monthsUntil, 4);
  assert.equal(r.confidence, 'medium');
  assert.equal(r.termsRolled, 0);
  assert.equal(r.windowStart, '2027-03');
  assert.equal(r.windowEnd, '2027-05');
});

test('rolled estimate is low confidence with wider window', () => {
  const r = estimateNextRenewal({ asOf: '2026-12-04', closingDate: '2016-09-15' });
  assert.equal(r.renewalMonth, '2031-09');
  assert.equal(r.termsRolled, 2);
  assert.equal(r.confidence, 'low');
  assert.equal(r.windowStart, '2031-06');
});

test('renewal exactly on asOf counts as upcoming', () => {
  const r = estimateNextRenewal({ asOf: '2027-03-01', closingDate: '2022-03-01' });
  assert.equal(r.renewalMonth, '2027-03');
  assert.equal(r.monthsUntil, 0);
});

test('confirmed date wins; refinance date beats closing date', () => {
  const c = estimateNextRenewal({ asOf: '2026-12-04', closingDate: '2019-01-01', confirmedRenewalDate: '2027-08-01' });
  assert.equal(c.renewalMonth, '2027-08');
  assert.equal(c.confidence, 'high');
  const rf = estimateNextRenewal({ asOf: '2026-12-04', closingDate: '2015-01-01', refinanceDate: '2024-06-10', termMonths: 36 });
  assert.equal(rf.renewalMonth, '2027-06');
  assert.equal(rf.confidence, 'medium');
});

test('past confirmed date rolls forward at medium confidence', () => {
  const r = estimateNextRenewal({ asOf: '2026-12-04', confirmedRenewalDate: '2025-02-01' });
  assert.equal(r.renewalMonth, '2030-02');
  assert.equal(r.confidence, 'medium');
});

test('no dates means unknown, never a guess', () => {
  const r = estimateNextRenewal({ asOf: '2026-12-04' });
  assert.equal(r.renewalMonth, null);
  assert.equal(r.confidence, 'none');
});
