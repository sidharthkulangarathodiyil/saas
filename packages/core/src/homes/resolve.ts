/**
 * Address → home → value, for one person. Pure orchestration: the outside world
 * (Google geocoding, feed listings, sold comps) comes in through `deps`, so this is fully testable.
 *
 * 1. Geocode the typed address (Google) to get a clean postal code, coordinates and place ID.
 * 2. Match against board listings at that postal code + street number (AUTO_MATCH / REVIEW thresholds).
 * 3. A match fills facts from the feed; otherwise the owner is asked (valuation/questions.ts).
 * 4. Value from nearby solds (valuation/comps.ts). No property type → no comps value (too unreliable).
 */
import { matchAddresses, parseAddressLine, AUTO_MATCH, REVIEW, type NormalizedAddress } from '../address/match.js';
import { compsValuation, type CompSale } from '../valuation/comps.js';
import type { Valuation } from '../valuation/types.js';
import type { ISODate } from '../dates.js';

export interface TypedAddress { line: string; unit?: string; city?: string; province?: string; postalCode?: string }

export interface Geocoded { placeId: string; latitude: number; longitude: number; postalCode: string; city: string; province: string; formatted: string }

export interface FeedListing {
  id: string; streetNumber: string; streetName: string; unit: string | null; postalCode: string;
  propertyType: string | null; beds: number | null; baths: number | null; sqft: number | null;
  latitude: number | null; longitude: number | null; status: string; soldPrice: number | null; closingDate: string | null;
}

export interface HomeDeps {
  geocode(q: string): Promise<Geocoded | null>;
  listingsAt(postalCode: string, streetNumber: string): Promise<FeedListing[]>;
  soldsNear(latitude: number, longitude: number, propertyType: string, sinceMonths: number): Promise<CompSale[]>;
}

export type HomeStatus = 'matched' | 'needs_review' | 'no_feed_match' | 'address_not_found';

export interface ResolvedHome {
  status: HomeStatus;
  geocoded?: Geocoded;
  address?: NormalizedAddress;
  listingId?: string;
  matchScore?: number;
  facts: { propertyType?: string; beds?: number; baths?: number; sqft?: number; lastSoldPrice?: number; lastSoldOn?: string };
  valuation: Valuation | null;
  compsUsed: number;
}

/** Facts the owner told us. They override feed facts (the feed knows the home as it was when it last sold). */
export interface OwnerFacts { propertyType?: string; beds?: number; baths?: number; sqft?: number }

export async function resolveHome(t: TypedAddress, deps: HomeDeps, asOf: ISODate, owner: OwnerFacts = {}): Promise<ResolvedHome> {
  const q = [t.unit ? `${t.unit}-${t.line}` : t.line, t.city, t.province, t.postalCode].filter(Boolean).join(', ');
  const g = await deps.geocode(q);
  if (!g) return { status: 'address_not_found', facts: {}, valuation: null, compsUsed: 0 };

  const line = t.unit ? `${t.line} Unit ${t.unit}` : t.line;
  const addr = parseAddressLine(line, g.postalCode);
  if (!addr) return { status: 'address_not_found', geocoded: g, facts: {}, valuation: null, compsUsed: 0 };

  const candidates = await deps.listingsAt(addr.postalCode, addr.streetNumber);
  let best: { l: FeedListing; score: number; decision: string } | undefined;
  for (const l of candidates) {
    const m = matchAddresses(addr, { streetNumber: l.streetNumber, streetName: l.streetName, unit: l.unit, postalCode: l.postalCode });
    if (!best || m.score > best.score) best = { l, score: m.score, decision: m.decision };
  }

  const facts: ResolvedHome['facts'] = {};
  let status: HomeStatus = 'no_feed_match';
  if (best && best.score >= REVIEW) {
    status = best.score >= AUTO_MATCH ? 'matched' : 'needs_review';
    // Use facts only from a confident match; a "review" match waits for the agent.
    if (status === 'matched') {
      // Most recent record for this home carries the freshest facts.
      const same = candidates
        .filter((l) => matchAddresses(addr, { streetNumber: l.streetNumber, streetName: l.streetName, unit: l.unit, postalCode: l.postalCode }).score >= AUTO_MATCH)
        .sort((a, b) => (b.closingDate ?? '').localeCompare(a.closingDate ?? ''));
      const f = same[0] ?? best.l;
      if (f.propertyType) facts.propertyType = f.propertyType;
      if (f.beds != null) facts.beds = f.beds;
      if (f.baths != null) facts.baths = f.baths;
      if (f.sqft != null) facts.sqft = f.sqft;
      const sold = same.find((l) => l.status === 'sold' && l.soldPrice);
      if (sold?.soldPrice) { facts.lastSoldPrice = sold.soldPrice; if (sold.closingDate) facts.lastSoldOn = sold.closingDate; }
    }
  }

  for (const k of ['propertyType', 'beds', 'baths', 'sqft'] as const) {
    if (owner[k] !== undefined) (facts as Record<string, unknown>)[k] = owner[k];
  }

  let valuation: Valuation | null = null, compsUsed = 0;
  if (facts.propertyType) {
    const sales = await deps.soldsNear(g.latitude, g.longitude, facts.propertyType, 18);
    const r = compsValuation({
      subject: { latitude: g.latitude, longitude: g.longitude, propertyType: facts.propertyType, sqft: facts.sqft ?? null, beds: facts.beds ?? null },
      sales, asOf,
    });
    valuation = r.valuation; compsUsed = r.compsUsed;
  }

  return {
    status, geocoded: g, address: addr, facts, valuation, compsUsed,
    ...(best ? { listingId: best.l.id, matchScore: best.score } : {}),
  };
}
