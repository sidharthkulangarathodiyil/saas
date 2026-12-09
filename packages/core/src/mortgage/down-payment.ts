/**
 * Minimum down payment rules for Canadian purchases, by purchase date.
 *
 * - From 2024-12-15: price under $1.5M -> 5% of the first $500k + 10% of the rest.
 *   $1.5M or more -> 20% (federal Department of Finance reform).
 * - 2016-02-15 to 2024-12-14: price under $1M -> 5% of first $500k + 10% of the rest.
 *   $1M or more -> 20%.
 * - 2012-07-09 to 2016-02-14: price under $1M -> 5%. $1M or more -> 20%.
 * - Before 2012-07-09: modelled as 5% (no insured price cap). Flagged approximate.
 *
 * Insured mortgages also add a default-insurance premium to the loan. Premium
 * rates below follow the schedule in effect since 2017-03-17 (verify against
 * the insurer's current schedule before launch). Earlier purchases are flagged
 * approximate.
 */

import { parseISODate, type ISODate } from '../dates.js';

export interface DownPaymentResult {
  minimumDownPayment: number;
  minimumPercent: number;
  rule: 'post-2024-12-15' | '2016-02-15-to-2024-12-14' | '2012-07-09-to-2016-02-14' | 'pre-2012-07-09';
  insurable: boolean;
  approximate: boolean;
}

const D_2024_12_15 = parseISODate('2024-12-15');
const D_2016_02_15 = parseISODate('2016-02-15');
const D_2012_07_09 = parseISODate('2012-07-09');
const D_2017_03_17 = parseISODate('2017-03-17');

function tiered(price: number): number {
  return Math.min(price, 500_000) * 0.05 + Math.max(price - 500_000, 0) * 0.1;
}

export function minimumDownPayment(price: number, purchaseDate: ISODate): DownPaymentResult {
  if (!(price > 0)) throw new Error('price must be > 0');
  const d = parseISODate(purchaseDate);

  if (d >= D_2024_12_15) {
    const insurable = price < 1_500_000;
    const amount = insurable ? tiered(price) : price * 0.2;
    return { minimumDownPayment: amount, minimumPercent: amount / price, rule: 'post-2024-12-15', insurable, approximate: false };
  }
  if (d >= D_2016_02_15) {
    const insurable = price < 1_000_000;
    const amount = insurable ? tiered(price) : price * 0.2;
    return { minimumDownPayment: amount, minimumPercent: amount / price, rule: '2016-02-15-to-2024-12-14', insurable, approximate: false };
  }
  if (d >= D_2012_07_09) {
    const insurable = price < 1_000_000;
    const amount = insurable ? price * 0.05 : price * 0.2;
    return { minimumDownPayment: amount, minimumPercent: amount / price, rule: '2012-07-09-to-2016-02-14', insurable, approximate: false };
  }
  return { minimumDownPayment: price * 0.05, minimumPercent: 0.05, rule: 'pre-2012-07-09', insurable: true, approximate: true };
}

/** Mortgage default-insurance premium as a share of the loan, by loan-to-value. */
export function insurancePremiumRate(loanToValue: number): number {
  if (loanToValue <= 0.65) return 0.006;
  if (loanToValue <= 0.75) return 0.017;
  if (loanToValue <= 0.8) return 0.024;
  if (loanToValue <= 0.85) return 0.028;
  if (loanToValue <= 0.9) return 0.031;
  if (loanToValue <= 0.95) return 0.04;
  throw new Error('loanToValue above 95% is not insurable');
}

export interface OpeningLoan {
  principal: number;
  downPayment: number;
  premium: number;
  approximate: boolean;
}

/**
 * Opening loan amount for a scenario. When the down payment is under 20%, the
 * insurance premium is added to the principal (the usual practice).
 */
export function openingLoan(price: number, downPayment: number, purchaseDate: ISODate): OpeningLoan {
  const base = price - downPayment;
  const ltv = base / price;
  if (ltv <= 0.8) return { principal: base, downPayment, premium: 0, approximate: false };
  const premium = base * insurancePremiumRate(ltv);
  const approximate = parseISODate(purchaseDate) < D_2017_03_17;
  return { principal: base + premium, downPayment, premium, approximate };
}
