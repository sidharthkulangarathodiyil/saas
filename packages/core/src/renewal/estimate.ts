/**
 * Mortgage renewal estimation.
 *
 * A Canadian mortgage term (commonly 5 years) ends on its maturity date.
 * At maturity the homeowner can renew, switch lenders or pay off the mortgage
 * without a prepayment penalty. We estimate the next maturity from the
 * closing (funding) date and the term, rolling forward through earlier terms.
 *
 * Every estimate carries a confidence level and a month window. Confirmed
 * dates (from the homeowner or agent) always win.
 */

import { addMonths, isBefore, monthsBetween, parseISODate, toISOMonth, type ISODate, type ISOMonth } from '../dates.js';

export type Confidence = 'high' | 'medium' | 'low' | 'none';
export type RenewalSource = 'confirmed' | 'estimated' | 'unknown';

export interface RenewalInput {
  asOf: ISODate;
  closingDate?: ISODate | null;
  /** If the mortgage was refinanced or switched, the new funding date. */
  refinanceDate?: ISODate | null;
  /** A maturity date confirmed by the homeowner, agent or mortgage professional. */
  confirmedRenewalDate?: ISODate | null;
  /** Term length in months. Defaults to 60 (5-year term). */
  termMonths?: number | null;
}

export interface RenewalEstimate {
  renewalMonth: ISOMonth | null;
  windowStart: ISOMonth | null;
  windowEnd: ISOMonth | null;
  monthsUntil: number | null;
  confidence: Confidence;
  source: RenewalSource;
  /** Number of earlier terms assumed to have rolled over (0 = still in first term). */
  termsRolled: number;
  note: string;
}

export const DEFAULT_TERM_MONTHS = 60;
const WINDOW_BY_CONFIDENCE: Record<Confidence, number> = { high: 0, medium: 1, low: 3, none: 0 };

function result(next: Date, asOf: Date, confidence: Confidence, source: RenewalSource, termsRolled: number, note: string): RenewalEstimate {
  const w = WINDOW_BY_CONFIDENCE[confidence];
  return {
    renewalMonth: toISOMonth(next),
    windowStart: toISOMonth(addMonths(next, -w)),
    windowEnd: toISOMonth(addMonths(next, w)),
    monthsUntil: monthsBetween(asOf, next),
    confidence,
    source,
    termsRolled,
    note,
  };
}

export function estimateNextRenewal(input: RenewalInput): RenewalEstimate {
  const asOf = parseISODate(input.asOf);
  const term = input.termMonths && input.termMonths > 0 ? input.termMonths : DEFAULT_TERM_MONTHS;

  if (input.confirmedRenewalDate) {
    const confirmed = parseISODate(input.confirmedRenewalDate);
    if (!isBefore(confirmed, asOf)) {
      return result(confirmed, asOf, 'high', 'confirmed', 0, 'Confirmed maturity date.');
    }
    // A confirmed date in the past: assume a renewal for the same term.
    let next = confirmed;
    let rolled = 0;
    while (isBefore(next, asOf)) {
      next = addMonths(next, term);
      rolled += 1;
    }
    return result(next, asOf, 'medium', 'estimated', rolled, 'Rolled forward from a past confirmed maturity; ask to reconfirm.');
  }

  const anchorISO = input.refinanceDate ?? input.closingDate;
  if (!anchorISO) {
    return {
      renewalMonth: null, windowStart: null, windowEnd: null, monthsUntil: null,
      confidence: 'none', source: 'unknown', termsRolled: 0,
      note: 'No closing or refinance date; cannot estimate.',
    };
  }

  const anchor = parseISODate(anchorISO);
  let next = addMonths(anchor, term);
  let rolled = 0;
  while (isBefore(next, asOf)) {
    next = addMonths(next, term);
    rolled += 1;
  }

  // Still in the first term: the estimate only depends on the term length.
  // After one or more rollovers, early renewals, refinances and switches make it less reliable.
  const confidence: Confidence = rolled === 0 ? 'medium' : 'low';
  const note = rolled === 0
    ? `Estimated from the ${input.refinanceDate ? 'refinance' : 'closing'} date and a ${term}-month term.`
    : `Estimated after ${rolled} assumed renewal(s); confirm with the homeowner.`;
  return result(next, asOf, confidence, 'estimated', rolled, note);
}
