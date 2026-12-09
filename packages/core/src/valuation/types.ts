/**
 * Valuation types. Values are always ranges with a method and an as-of date.
 */

import type { ISODate } from '../dates.js';

export type ValuationMethod =
  | 'comparable_sales'  // our comps model on VOW sold data (valuation/comps.ts)
  | 'licensed_avm'      // e.g. a licensed Canadian AVM (Teranet "Home Value Range")
  | 'index_adjusted'    // purchase price moved by a licensed price index
  | 'owner_adjusted'    // homeowner-tuned on top of another method
  | 'agent_cma';        // value entered by the agent from their own CMA

export interface ValuationRange {
  low: number;
  mid: number;
  high: number;
}

export interface Valuation extends ValuationRange {
  method: ValuationMethod;
  asOf: ISODate;
  /** 0-1, from the provider when available, otherwise from our own rules. */
  confidenceScore: number;
  provider: string;
  inputs: Record<string, unknown>;
}

export interface PropertyRef {
  addressLine: string;
  unit?: string | null;
  city: string;
  province: string;
  postalCode: string;
  propertyType?: 'detached' | 'semi' | 'town' | 'condo_apt' | 'other' | null;
}

/** Any valuation source implements this. Keep providers swappable: data licences change. */
export interface ValuationProvider {
  readonly name: string;
  readonly method: ValuationMethod;
  estimate(property: PropertyRef, asOf: ISODate): Promise<Valuation | null>;
}

/** Comparable-sales values below this confidence rank after a licensed AVM. */
export const COMPS_MIN_CONFIDENCE = 0.5;

/**
 * Choose the best available valuation:
 * agent CMA > owner-adjusted > confident comps > licensed AVM > weak comps > index.
 */
export function pickBestValuation(candidates: Array<Valuation | null | undefined>): Valuation | null {
  const valid = candidates.filter((v): v is Valuation => !!v && v.low > 0 && v.mid >= v.low && v.high >= v.mid);
  const tiers: Array<(v: Valuation) => boolean> = [
    (v) => v.method === 'agent_cma',
    (v) => v.method === 'owner_adjusted',
    (v) => v.method === 'comparable_sales' && v.confidenceScore >= COMPS_MIN_CONFIDENCE,
    (v) => v.method === 'licensed_avm',
    (v) => v.method === 'comparable_sales',
    (v) => v.method === 'index_adjusted',
  ];
  for (const tier of tiers) {
    const hits = valid.filter(tier).sort((a, b) => b.asOf.localeCompare(a.asOf));
    if (hits.length) return hits[0]!;
  }
  return null;
}
