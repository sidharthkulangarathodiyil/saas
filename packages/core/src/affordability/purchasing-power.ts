/**
 * Purchasing power under Canadian qualification rules (Homebot's
 * "Purchasing Power", made Canadian).
 *
 * - Stress test: qualify at the greater of contract rate + 2% or 5.25% (OSFI MQR).
 * - Debt service: GDS <= 39%, TDS <= 44% by default (common insured limits;
 *   lenders vary, so both are configurable).
 * - Housing costs: mortgage payment at the qualifying rate + property tax
 *   + heating + 50% of condo fees.
 * - Minimum down payment by date and the default-insurance premium apply.
 *
 * Informational only: not a mortgage approval or advice. Route real
 * questions to a licensed mortgage professional.
 */

import { monthlyPayment } from '../mortgage/canadian.js';
import { insurancePremiumRate, minimumDownPayment } from '../mortgage/down-payment.js';

export const MQR_FLOOR = 0.0525;
export const MQR_BUFFER = 0.02;

export function qualifyingRate(contractRate: number, floor = MQR_FLOOR, buffer = MQR_BUFFER): number {
  return Math.max(contractRate + buffer, floor);
}

export interface AffordabilityInput {
  annualIncome: number;
  monthlyDebtPayments: number;
  /** Cash available for the purchase (down payment + closing costs). */
  cashAvailable: number;
  contractRate: number;
  purchaseDate: string;
  /** Annual property tax as a share of price (municipal rates vary; set per area). */
  propertyTaxRate?: number;
  monthlyHeating?: number;
  monthlyCondoFees?: number;
  gdsLimit?: number;
  tdsLimit?: number;
  amortizationYearsInsured?: number;
  amortizationYearsUninsured?: number;
  /** Closing costs (land transfer tax, legal, etc.) for a given price, paid from cash. */
  closingCosts?: (price: number) => number;
}

export interface AffordabilityResult {
  maxPrice: number;
  mortgage: number;
  downPayment: number;
  closingCosts: number;
  insured: boolean;
  qualifyingRate: number;
  monthlyPaymentAtContractRate: number;
  bindingConstraint: 'gds' | 'tds' | 'down_payment' | 'none';
}

interface Check {
  ok: boolean;
  reason: AffordabilityResult['bindingConstraint'];
  mortgage: number;
  dp: number;
  closing: number;
  insured: boolean;
}

function check(price: number, i: Required<Omit<AffordabilityInput, 'closingCosts'>> & { closingCosts: (p: number) => number }): Check {
  const closing = i.closingCosts(price);
  const dp = Math.min(i.cashAvailable - closing, price);
  if (dp <= 0) return { ok: false, reason: 'down_payment', mortgage: 0, dp: 0, closing, insured: false };
  const loan = price - dp;
  if (loan <= 0) return { ok: true, reason: 'none', mortgage: 0, dp, closing, insured: false };

  const min = minimumDownPayment(price, i.purchaseDate);
  if (dp + 0.005 < min.minimumDownPayment) return { ok: false, reason: 'down_payment', mortgage: 0, dp, closing, insured: false };

  const ltv = loan / price;
  const insured = ltv > 0.8;
  const principal = insured ? loan * (1 + insurancePremiumRate(ltv)) : loan;
  const amortMonths = (insured ? i.amortizationYearsInsured : i.amortizationYearsUninsured) * 12;
  const qPayment = monthlyPayment(principal, qualifyingRate(i.contractRate), amortMonths);

  const monthlyIncome = i.annualIncome / 12;
  const housing = qPayment + (price * i.propertyTaxRate) / 12 + i.monthlyHeating + 0.5 * i.monthlyCondoFees;
  if (housing / monthlyIncome > i.gdsLimit) return { ok: false, reason: 'gds', mortgage: principal, dp, closing, insured };
  if ((housing + i.monthlyDebtPayments) / monthlyIncome > i.tdsLimit) return { ok: false, reason: 'tds', mortgage: principal, dp, closing, insured };
  return { ok: true, reason: 'none', mortgage: principal, dp, closing, insured };
}

export function maxPurchasePrice(input: AffordabilityInput): AffordabilityResult | null {
  const i = {
    propertyTaxRate: 0.0075,
    monthlyHeating: 100,
    monthlyCondoFees: 0,
    gdsLimit: 0.39,
    tdsLimit: 0.44,
    amortizationYearsInsured: 25,
    amortizationYearsUninsured: 30,
    closingCosts: () => 0,
    ...input,
  } as Required<Omit<AffordabilityInput, 'closingCosts'>> & { closingCosts: (p: number) => number };

  if (!(i.annualIncome > 0) || !(i.cashAvailable > 0)) return null;

  let lo = 0;
  let hi = 20_000_000;
  let best: Check | null = null;
  let failReason: AffordabilityResult['bindingConstraint'] = 'none';
  for (let iter = 0; iter < 60 && hi - lo > 1; iter++) {
    const mid = (lo + hi) / 2;
    const c = check(mid, i);
    if (c.ok) {
      lo = mid;
      best = c;
    } else {
      hi = mid;
      failReason = c.reason;
    }
  }
  if (!best || lo < 1) return null;
  let price = Math.floor(lo);
  // Snap to the exact boundary (binary search on floats can stop $1 short).
  while (check(price + 1, i).ok) price += 1;
  const final = check(price, i);
  return {
    maxPrice: price,
    mortgage: final.mortgage,
    downPayment: final.dp,
    closingCosts: final.closing,
    insured: final.insured,
    qualifyingRate: qualifyingRate(i.contractRate),
    monthlyPaymentAtContractRate: monthlyPayment(final.mortgage, i.contractRate, (final.insured ? i.amortizationYearsInsured : i.amortizationYearsUninsured) * 12),
    bindingConstraint: failReason,
  };
}

/**
 * Ontario provincial land transfer tax for a property with one or two
 * single-family residences. Excludes the Toronto municipal tax and
 * first-time buyer refunds: add those separately where they apply.
 */
export function ontarioLandTransferTax(price: number): number {
  const brackets: Array<[number, number]> = [
    [55_000, 0.005],
    [250_000, 0.01],
    [400_000, 0.015],
    [2_000_000, 0.02],
    [Infinity, 0.025],
  ];
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of brackets) {
    if (price <= lower) break;
    tax += (Math.min(price, upper) - lower) * rate;
    lower = upper;
  }
  return Math.round(tax * 100) / 100;
}
