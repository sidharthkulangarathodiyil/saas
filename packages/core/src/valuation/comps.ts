/**
 * Comparable-sales valuation from feed sold data.
 *
 * 1. Select sales of the same property type nearby and recent, widening the
 *    search in stages until enough comparables are found.
 * 2. Time-adjust each sale to today with a price-index ratio (if provided).
 * 3. Use price per square foot when sizes are known, otherwise price.
 * 4. Weight by distance, recency and size similarity; the weighted median is
 *    the midpoint, weighted quartiles (with a floor) form the range.
 *
 * Accuracy must be measured on held-out real sales by area (median absolute
 * % error, share within 10%) before values are shown to homeowners.
 */

import { monthsBetween, parseISODate, type ISODate } from '../dates.js';
import type { Valuation } from './types.js';

export interface CompSale {
  soldPrice: number;
  closingDate: ISODate;
  latitude: number;
  longitude: number;
  propertyType: string;
  sqft: number | null;
  beds: number | null;
}

export interface Subject {
  latitude: number;
  longitude: number;
  propertyType: string;
  sqft: number | null;
  beds: number | null;
}

export interface CompsInput {
  subject: Subject;
  sales: CompSale[];
  asOf: ISODate;
  /** Returns indexNow / indexAtSaleMonth for a sale date; defaults to 1 (no adjustment). */
  timeAdjust?: (closingDate: ISODate) => number;
  minComps?: number;
  minBand?: number;
  stages?: Array<{ radiusKm: number; months: number }>;
}

export const DEFAULT_STAGES = [
  { radiusKm: 0.5, months: 6 },
  { radiusKm: 1, months: 6 },
  { radiusKm: 1, months: 12 },
  { radiusKm: 2, months: 12 },
  { radiusKm: 3, months: 18 },
];

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function weightedQuantile(values: number[], weights: number[], q: number): number {
  const idx = values.map((v, i) => [v, weights[i]!] as const).sort((a, b) => a[0] - b[0]);
  const total = idx.reduce((s, [, w]) => s + w, 0);
  let acc = 0;
  for (const [v, w] of idx) {
    acc += w;
    if (acc >= q * total) return v;
  }
  return idx[idx.length - 1]![0];
}

export interface CompsResult {
  valuation: Valuation | null;
  compsUsed: number;
  stage: { radiusKm: number; months: number } | null;
}

export function compsValuation(input: CompsInput): CompsResult {
  const { subject, asOf } = input;
  const minComps = input.minComps ?? 4;
  const minBand = input.minBand ?? 0.05;
  const stages = input.stages ?? DEFAULT_STAGES;
  const asOfDate = parseISODate(asOf);
  const timeAdjust = input.timeAdjust ?? (() => 1);

  for (const stage of stages) {
    const picked = input.sales
      .filter((s) => s.propertyType === subject.propertyType && s.soldPrice > 0)
      .map((s) => ({
        s,
        km: haversineKm(subject.latitude, subject.longitude, s.latitude, s.longitude),
        months: monthsBetween(parseISODate(s.closingDate), asOfDate),
      }))
      .filter((c) => c.km <= stage.radiusKm && c.months >= 0 && c.months <= stage.months)
      .filter((c) => subject.beds == null || c.s.beds == null || Math.abs(c.s.beds - subject.beds) <= 1)
      .filter((c) => subject.sqft == null || c.s.sqft == null || Math.abs(c.s.sqft - subject.sqft) / subject.sqft <= 0.3);

    if (picked.length < minComps) continue;

    const usePsf = subject.sqft != null && picked.filter((c) => c.s.sqft != null).length >= minComps;
    const rows = picked.filter((c) => !usePsf || c.s.sqft != null);
    const implied = rows.map((c) => {
      const adj = c.s.soldPrice * timeAdjust(c.s.closingDate);
      return usePsf ? (adj / c.s.sqft!) * subject.sqft! : adj;
    });
    const weights = rows.map((c) => {
      const sizeSim = subject.sqft && c.s.sqft ? 1 - Math.min(Math.abs(c.s.sqft - subject.sqft) / subject.sqft, 0.5) : 0.75;
      return (1 / (1 + c.km)) * (1 / (1 + c.months / 6)) * sizeSim;
    });

    const mid = weightedQuantile(implied, weights, 0.5);
    const q1 = weightedQuantile(implied, weights, 0.25);
    const q3 = weightedQuantile(implied, weights, 0.75);
    const smallSamplePenalty = rows.length < 8 ? (8 - rows.length) * 0.01 : 0;
    const halfWidth = Math.max((q3 - q1) / 2 / mid, minBand) + smallSamplePenalty;
    const dispersion = (q3 - q1) / mid;
    const confidenceScore = Math.max(0.1, Math.min(1, rows.length / 8) * (1 - Math.min(dispersion, 0.5)));

    return {
      compsUsed: rows.length,
      stage,
      valuation: {
        low: mid * (1 - halfWidth),
        mid,
        high: mid * (1 + halfWidth),
        method: 'comparable_sales',
        asOf,
        confidenceScore: Math.round(confidenceScore * 100) / 100,
        provider: 'keyline_comps_v1',
        inputs: { comps: rows.length, usePricePerSqft: usePsf, radiusKm: stage.radiusKm, months: stage.months, dispersion: Math.round(dispersion * 1000) / 1000 },
      },
    };
  }
  return { valuation: null, compsUsed: 0, stage: null };
}
