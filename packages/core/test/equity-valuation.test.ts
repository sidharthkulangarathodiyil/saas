import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateEquity } from '../src/equity/estimate.js';
import { indexAdjustedValue } from '../src/valuation/index-adjusted.js';
import { pickBestValuation, type Valuation } from '../src/valuation/types.js';

const rates: Record<string, number> = { '2019-05': 0.0329, '2024-05': 0.0519 };
const lookup = (m: string) => rates[m];

test('index-adjusted value and widening band', () => {
  const v = indexAdjustedValue({ purchasePrice: 800_000, purchaseDate: '2019-05-15', asOf: '2026-12-04', indexAtPurchase: 800, indexNow: 1000, indexName: 'test-index' });
  assert.equal(Math.round(v.mid), 1_000_000);
  // 7.5 years -> +2 points -> 10% band
  assert.equal(Math.round(v.low), 900_000);
  assert.equal(Math.round(v.high), 1_100_000);
  assert.equal(v.method, 'index_adjusted');
});

test('equity range is ordered and uses both down-payment scenarios', () => {
  const e = estimateEquity({
    asOf: '2026-12-04', purchasePrice: 800_000, purchaseDate: '2019-05-15',
    value: { low: 900_000, mid: 1_000_000, high: 1_100_000 },
    rateLookup: lookup, fallbackRate: 0.05,
  });
  assert.ok(e.balanceLow <= e.balanceMid && e.balanceMid <= e.balanceHigh);
  assert.ok(e.equityLow <= e.equityMid && e.equityMid <= e.equityHigh);
  assert.equal(e.assumptions.downPaymentScenarios.length, 2);
  assert.equal(e.assumptions.usedFallbackRate, false);
  assert.equal(e.confidence, 'medium');
  // Balance can never exceed the insured opening loan or go negative.
  assert.ok(e.balanceHigh < 745_000 * 1.031 && e.balanceLow > 0);
});

test('missing rate months fall back and lower confidence', () => {
  const e = estimateEquity({
    asOf: '2026-12-04', purchasePrice: 800_000, purchaseDate: '2018-02-01',
    value: { low: 900_000, mid: 1_000_000, high: 1_100_000 },
    rateLookup: lookup, fallbackRate: 0.05,
  });
  assert.equal(e.assumptions.usedFallbackRate, true);
  assert.equal(e.confidence, 'low');
});

test('confirmed balance overrides the model', () => {
  const e = estimateEquity({
    asOf: '2026-12-04', purchasePrice: 800_000, purchaseDate: '2019-05-15',
    value: { low: 900_000, mid: 1_000_000, high: 1_100_000 },
    rateLookup: lookup, fallbackRate: 0.05, confirmedBalance: 410_000,
  });
  assert.equal(e.equityMid, 590_000);
  assert.equal(e.confidence, 'high');
});

test('pickBestValuation prefers agent CMA, then owner, then AVM, then index', () => {
  const base = { low: 1, mid: 2, high: 3, asOf: '2026-12-01', confidenceScore: 0.5, provider: 'x', inputs: {} };
  const idx: Valuation = { ...base, method: 'index_adjusted' };
  const avm: Valuation = { ...base, method: 'licensed_avm' };
  const cma: Valuation = { ...base, method: 'agent_cma' };
  assert.equal(pickBestValuation([idx, avm])?.method, 'licensed_avm');
  assert.equal(pickBestValuation([idx, avm, cma])?.method, 'agent_cma');
  assert.equal(pickBestValuation([null, { ...idx, low: 5 }]), null); // invalid ordering rejected
});
