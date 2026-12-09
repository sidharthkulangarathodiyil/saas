/**
 * Equity estimation.
 *
 * Without the homeowner's mortgage data we cannot know the real balance, so we
 * model a range of realistic scenarios and report a range:
 *   - down payment: the legal minimum for the purchase date (with insurance
 *     premium added) and 20% down
 *   - rate: the historical rate for each term start, plus or minus a band
 * The balance range is the min/max across scenarios; the midpoint is the median.
 * A balance confirmed by the homeowner replaces the model entirely.
 */

import { addMonths, monthsBetween, parseISODate, toISOMonth, type ISODate, type ISOMonth } from '../dates.js';
import { balanceWithRenewals, type RateSegment } from '../mortgage/canadian.js';
import { minimumDownPayment, openingLoan } from '../mortgage/down-payment.js';
import type { ValuationRange } from '../valuation/types.js';

export type RateLookup = (month: ISOMonth) => number | undefined;

export interface EquityInput {
  asOf: ISODate;
  purchasePrice: number;
  purchaseDate: ISODate;
  value: ValuationRange;
  /** Historical effective 5-year fixed rate for new mortgages, by month. */
  rateLookup: RateLookup;
  /** Used when the lookup has no value for a month. */
  fallbackRate: number;
  amortizationMonths?: number;
  termMonths?: number;
  /** +/- band applied to looked-up rates, as a decimal (0.0075 = 0.75 points). */
  rateBand?: number;
  confirmedBalance?: number | null;
}

export interface EquityEstimate {
  balanceLow: number;
  balanceMid: number;
  balanceHigh: number;
  equityLow: number;
  equityMid: number;
  equityHigh: number;
  equityPercentMid: number;
  confidence: 'high' | 'medium' | 'low';
  approximate: boolean;
  assumptions: {
    amortizationMonths: number;
    termMonths: number;
    rateBand: number;
    downPaymentScenarios: number[];
    usedFallbackRate: boolean;
    monthsSincePurchase: number;
  };
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function buildRateSegments(
  purchaseDate: ISODate,
  monthsElapsed: number,
  termMonths: number,
  rateLookup: RateLookup,
  fallbackRate: number,
  offset: number,
): { segments: RateSegment[]; usedFallback: boolean } {
  const start = parseISODate(purchaseDate);
  const segments: RateSegment[] = [];
  let usedFallback = false;
  for (let m = 0; m < monthsElapsed; m += termMonths) {
    const month = toISOMonth(addMonths(start, m));
    let rate = rateLookup(month);
    if (rate === undefined) {
      rate = fallbackRate;
      usedFallback = true;
    }
    segments.push({ months: Math.min(termMonths, monthsElapsed - m), annualRate: Math.max(rate + offset, 0) });
  }
  return { segments, usedFallback };
}

export function estimateEquity(input: EquityInput): EquityEstimate {
  const amortizationMonths = input.amortizationMonths ?? 300;
  const termMonths = input.termMonths ?? 60;
  const rateBand = input.rateBand ?? 0.0075;
  const monthsElapsed = Math.max(monthsBetween(parseISODate(input.purchaseDate), parseISODate(input.asOf)), 0);
  const { low: vLow, mid: vMid, high: vHigh } = input.value;

  if (input.confirmedBalance != null && input.confirmedBalance >= 0) {
    const b = input.confirmedBalance;
    return {
      balanceLow: b, balanceMid: b, balanceHigh: b,
      equityLow: vLow - b, equityMid: vMid - b, equityHigh: vHigh - b,
      equityPercentMid: vMid > 0 ? (vMid - b) / vMid : 0,
      confidence: 'high', approximate: false,
      assumptions: { amortizationMonths, termMonths, rateBand: 0, downPaymentScenarios: [], usedFallbackRate: false, monthsSincePurchase: monthsElapsed },
    };
  }

  const minDp = minimumDownPayment(input.purchasePrice, input.purchaseDate);
  const dpScenarios = minDp.minimumPercent < 0.2 ? [minDp.minimumDownPayment, input.purchasePrice * 0.2] : [input.purchasePrice * 0.2];

  const balances: number[] = [];
  let usedFallbackRate = false;
  let approximate = minDp.approximate;
  for (const dp of dpScenarios) {
    const loan = openingLoan(input.purchasePrice, dp, input.purchaseDate);
    approximate = approximate || loan.approximate;
    for (const offset of [-rateBand, 0, rateBand]) {
      const { segments, usedFallback } = buildRateSegments(input.purchaseDate, monthsElapsed, termMonths, input.rateLookup, input.fallbackRate, offset);
      usedFallbackRate = usedFallbackRate || usedFallback;
      balances.push(balanceWithRenewals(loan.principal, amortizationMonths, segments));
    }
  }

  const balanceLow = Math.min(...balances);
  const balanceHigh = Math.max(...balances);
  const balanceMid = median(balances);
  const confidence: EquityEstimate['confidence'] = usedFallbackRate || approximate ? 'low' : 'medium';

  return {
    balanceLow, balanceMid, balanceHigh,
    equityLow: vLow - balanceHigh,
    equityMid: vMid - balanceMid,
    equityHigh: vHigh - balanceLow,
    equityPercentMid: vMid > 0 ? (vMid - balanceMid) / vMid : 0,
    confidence,
    approximate,
    assumptions: { amortizationMonths, termMonths, rateBand, downPaymentScenarios: dpScenarios, usedFallbackRate, monthsSincePurchase: monthsElapsed },
  };
}
