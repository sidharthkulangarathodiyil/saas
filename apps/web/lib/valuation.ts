/**
 * Valuation reports (a quick CMA). Sold homes come only through comparable_sales(), which applies the board
 * data gate in the database. The value is our comparable-sales model (@keyline/core); every "why" line is
 * built from the sale's own facts, so nothing on the report is invented.
 */
import { compsValuation, whyComp, toISODate, type CompSale } from '@keyline/core';
import type { Tx } from '@keyline/db';

export type PropertyType = 'detached' | 'semi' | 'town' | 'condo_apt' | 'other';
export interface Subject { propertyType: PropertyType; beds: number | null; baths: number | null; sqft: number | null; yearBuilt: number | null; parking: number | null; streetName: string | null }
export interface Comp {
  listingId: string; address: string; city: string | null; soldPrice: number; closingDate: string; lat: number; lng: number;
  km: number; months: number; beds: number | null; baths: number | null; sqft: number | null;
  weight: number; why: string; by: 'keyline' | 'agent'; selected: boolean; counted: boolean;
}
export interface Worked { low: number; mid: number; high: number; confidence: number; comps: Comp[] }

/** Comparables we show on a report, and work the value from. */
export const SHOWN = 8;

interface SaleRow { id: string; street_number: string | null; street_name: string | null; unit: string | null; city: string | null; property_type: string | null;
  beds: number | null; baths: number | null; sqft: number | null; sold_price: string; closing_date: string; latitude: string; longitude: string }

export async function nearbySales(tx: Tx, orgId: string, userId: string, lat: number, lng: number): Promise<SaleRow[]> {
  return (await tx.query<SaleRow>(`select *, closing_date::text as closing_date from comparable_sales($1, $2, $3, $4, 3, 18)`, [orgId, userId, lat, lng])).rows;
}

const addressOf = (r: SaleRow) => [r.unit ? `${r.unit}-` : '', r.street_number ?? '', r.street_number ? ' ' : '', r.street_name ?? ''].join('').trim() || 'Address withheld';
const toSale = (r: SaleRow): CompSale => ({ soldPrice: Number(r.sold_price), closingDate: r.closing_date as CompSale['closingDate'], latitude: Number(r.latitude),
  longitude: Number(r.longitude), propertyType: r.property_type ?? 'other', sqft: r.sqft, beds: r.beds });

/** First pass: the model picks the closest, newest, most alike sales; we keep the strongest few and value from those. */
export function firstValue(subject: Subject, lat: number, lng: number, rows: SaleRow[]): Worked | null {
  const asOf = toISODate(new Date());
  const sales = rows.map(toSale);
  const subj = { latitude: lat, longitude: lng, propertyType: subject.propertyType, sqft: subject.sqft, beds: subject.beds };
  const r = compsValuation({ subject: subj, sales, asOf });
  if (!r.valuation) return null;
  const top = r.comps.slice(0, SHOWN);
  const picked = new Set(top.map((c) => c.index));
  // Every same-type sale nearby, so the agent can add one the model left out.
  const all: Comp[] = rows.map((row, i) => {
    const d = top.find((c) => c.index === i);
    const km = d?.km ?? haversine(lat, lng, Number(row.latitude), Number(row.longitude));
    const months = d?.months ?? monthsAgo(row.closing_date);
    return {
      listingId: row.id, address: addressOf(row), city: row.city, soldPrice: Number(row.sold_price), closingDate: row.closing_date, lat: Number(row.latitude), lng: Number(row.longitude),
      km: Math.round(km * 100) / 100, months, beds: row.beds, baths: row.baths, sqft: row.sqft, weight: d?.weight ?? 0,
      why: whyComp(subject, { streetName: row.street_name, beds: row.beds, sqft: row.sqft }, km, months),
      by: 'keyline' as const, selected: picked.has(i), counted: picked.has(i),
    };
  }).filter((c, i) => c.selected || (rows[i]!.property_type ?? 'other') === subject.propertyType);
  return revalue(subject, lat, lng, all);
}

/** Value from exactly the comparables that are selected (after the agent adds or removes some). */
export function revalue(subject: Subject, lat: number, lng: number, comps: Comp[]): Worked | null {
  const chosen = comps.filter((c) => c.selected);
  if (!chosen.length) return null;
  const sales: CompSale[] = chosen.map((c) => ({ soldPrice: c.soldPrice, closingDate: c.closingDate as CompSale['closingDate'], latitude: c.lat, longitude: c.lng, propertyType: subject.propertyType, sqft: c.sqft, beds: c.beds }));
  // The agent's choice stands: one wide stage, no bedroom filter. Size still has to be within 30% to count.
  const r = compsValuation({
    subject: { latitude: lat, longitude: lng, propertyType: subject.propertyType, sqft: subject.sqft, beds: null },
    sales, asOf: toISODate(new Date()), minComps: Math.min(3, chosen.length), stages: [{ radiusKm: 50, months: 36 }],
  });
  if (!r.valuation) return null;
  const used = new Map(r.comps.map((d) => [d.index, d]));
  const best = Math.max(...r.comps.map((d) => d.weight), 0);
  const out = comps.map((c) => {
    const i = chosen.indexOf(c);
    const d = i >= 0 ? used.get(i) : undefined;
    return { ...c, counted: !!d, weight: d && best ? d.weight / best : 0 };
  });
  return { low: Math.round(r.valuation.low / 1000) * 1000, mid: Math.round(r.valuation.mid / 1000) * 1000, high: Math.round(r.valuation.high / 1000) * 1000,
    confidence: r.valuation.confidenceScore, comps: out.sort((a, b) => Number(b.selected) - Number(a.selected) || b.weight - a.weight || a.km - b.km) };
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function monthsAgo(d: string) {
  const a = new Date(d), b = new Date();
  return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth());
}

export const TYPE_LABEL: Record<PropertyType, string> = { detached: 'Detached', semi: 'Semi-detached', town: 'Townhouse', condo_apt: 'Condo', other: 'Other' };
