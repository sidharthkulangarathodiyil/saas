/**
 * Long-term rent estimate from leased comparables in the feed (Homebot shows
 * short-term rental potential; many Canadian cities restrict short-term
 * rentals, so we estimate long-term rent instead).
 */

import type { ListingRecord } from '../feeds/reso.js';
import { compsValuation, type Subject } from './comps.js';

export interface RentEstimate {
  low: number;
  mid: number;
  high: number;
  comps: number;
  confidenceScore: number;
}

export function rentEstimate(subject: Subject, listings: ListingRecord[], asOf: string): RentEstimate | null {
  const leases = listings
    .filter((l) => l.transactionType === 'lease' && l.status === 'sold' && l.soldPrice && l.closingDate && l.latitude != null && l.longitude != null)
    .map((l) => ({
      soldPrice: l.soldPrice!, closingDate: l.closingDate!, latitude: l.latitude!, longitude: l.longitude!,
      propertyType: l.propertyType, sqft: l.sqft, beds: l.beds,
    }));
  const r = compsValuation({ subject, sales: leases, asOf, minComps: 3, minBand: 0.05 });
  if (!r.valuation) return null;
  const v = r.valuation;
  return { low: Math.round(v.low), mid: Math.round(v.mid), high: Math.round(v.high), comps: r.compsUsed, confidenceScore: v.confidenceScore };
}
