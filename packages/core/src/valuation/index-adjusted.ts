/**
 * Index-adjusted value: purchase price moved by a regional benchmark price
 * index between the purchase month and the latest month.
 *
 * This is a fallback, not an AVM. It ignores renovations and the home's own
 * condition, so the uncertainty band widens with time since purchase.
 * Use only with an index you are licensed to use commercially.
 */

import { monthsBetween, parseISODate, type ISODate } from '../dates.js';
import type { Valuation } from './types.js';

export interface IndexAdjustedInput {
  purchasePrice: number;
  purchaseDate: ISODate;
  asOf: ISODate;
  indexAtPurchase: number;
  indexNow: number;
  indexName: string;
  /** Base half-width of the range. Default 8%. */
  baseBand?: number;
}

export function indexAdjustedValue(input: IndexAdjustedInput): Valuation {
  if (!(input.purchasePrice > 0)) throw new Error('purchasePrice must be > 0');
  if (!(input.indexAtPurchase > 0) || !(input.indexNow > 0)) throw new Error('index values must be > 0');

  const ratio = input.indexNow / input.indexAtPurchase;
  const mid = input.purchasePrice * ratio;
  const years = Math.max(monthsBetween(parseISODate(input.purchaseDate), parseISODate(input.asOf)), 0) / 12;
  // +1 point per 3 years since purchase, capped at 15% total half-width.
  const band = Math.min((input.baseBand ?? 0.08) + Math.floor(years / 3) * 0.01, 0.15);

  return {
    low: mid * (1 - band),
    mid,
    high: mid * (1 + band),
    method: 'index_adjusted',
    asOf: input.asOf,
    confidenceScore: Math.max(0.2, 1 - band * 4),
    provider: input.indexName,
    inputs: { ratio, band, years: Math.round(years * 10) / 10 },
  };
}
