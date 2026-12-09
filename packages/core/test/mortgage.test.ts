import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balanceAfter, balanceWithRenewals, monthlyPayment, monthlyRate } from '../src/mortgage/canadian.js';
import { insurancePremiumRate, minimumDownPayment, openingLoan } from '../src/mortgage/down-payment.js';

const close = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

test('semi-annual compounding monthly rate', () => {
  close(monthlyRate(0.06), 0.004938622, 1e-9);
  close(monthlyRate(0.06, 'monthly'), 0.005, 1e-12);
});

test('textbook payment: $100k, 6%, 25 years, semi-annual = $639.81', () => {
  close(monthlyPayment(100_000, 0.06, 300), 639.81);
});

test('balance after 5 years matches closed form', () => {
  close(balanceAfter(100_000, 0.06, 300, 60), 89_836.7, 0.05);
});

test('renewal recalculates payment on remaining amortization', () => {
  const b = balanceWithRenewals(100_000, 300, [
    { months: 60, annualRate: 0.06 },
    { months: 60, annualRate: 0.04 },
  ]);
  close(b, 73_551.03, 0.05);
});

test('zero rate and full payoff edge cases', () => {
  close(monthlyPayment(120_000, 0, 120), 1000);
  close(balanceAfter(100_000, 0.05, 300, 300), 0, 0.01);
  assert.equal(balanceWithRenewals(0, 300, [{ months: 60, annualRate: 0.05 }]), 0);
});

test('minimum down payment by date', () => {
  // After 2024-12-15: $1.2M -> 25k + 70k = 95k
  close(minimumDownPayment(1_200_000, '2025-03-01').minimumDownPayment, 95_000);
  // Same price in 2023: over the $1M cap -> 20%
  const pre = minimumDownPayment(1_200_000, '2023-03-01');
  close(pre.minimumDownPayment, 240_000);
  assert.equal(pre.insurable, false);
  // $1.5M exactly after reform -> 20%
  close(minimumDownPayment(1_500_000, '2025-01-10').minimumDownPayment, 300_000);
  // $800k in 2020 -> 25k + 30k
  close(minimumDownPayment(800_000, '2020-06-01').minimumDownPayment, 55_000);
  // $800k in 2014 -> flat 5%
  close(minimumDownPayment(800_000, '2014-06-01').minimumDownPayment, 40_000);
  assert.equal(minimumDownPayment(800_000, '2010-06-01').approximate, true);
});

test('insurance premium tiers and opening loan', () => {
  assert.equal(insurancePremiumRate(0.95), 0.04);
  assert.equal(insurancePremiumRate(0.9), 0.031);
  assert.equal(insurancePremiumRate(0.85), 0.028);
  assert.throws(() => insurancePremiumRate(0.96));
  const loan = openingLoan(500_000, 25_000, '2021-05-01'); // 95% LTV
  close(loan.premium, 475_000 * 0.04);
  close(loan.principal, 475_000 * 1.04);
  assert.equal(openingLoan(500_000, 100_000, '2021-05-01').premium, 0);
});
