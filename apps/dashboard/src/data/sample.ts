/**
 * Deterministic SAMPLE data: made-up clients, made-up sold comparables and
 * illustrative rates. Replaced by the API (contacts, VOW sales, Bank of Canada
 * rate series) in production.
 */

export interface SampleSale {
  soldPrice: number; closingDate: string; latitude: number; longitude: number;
  propertyType: string; sqft: number; beds: number;
}

export interface SampleContact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  address: string;
  city: string;
  postalCode: string;
  area: string;
  latitude: number;
  longitude: number;
  propertyType: 'detached' | 'semi' | 'town' | 'condo_apt';
  sqft: number;
  beds: number;
  closingDate: string | null;
  purchasePrice: number | null;
  expressConsent: boolean;
  opens60d: number;
  portalViews30d: number;
  positiveReplies90d: number;
  saidMoving: boolean | null;
  daysSinceAgentContact: number | null;
  cmaRequested: boolean;
  possiblyMoved: boolean;
  listingEvent: { type: 'listed' | 'expired' | 'terminated'; ageDays: number; brokerage: string } | null;
}

/** Illustrative effective 5-year fixed rates by year (replace with the Bank of Canada series). */
export const ILLUSTRATIVE_RATES: Record<number, number> = {
  2008: 0.055, 2009: 0.042, 2010: 0.044, 2011: 0.04, 2012: 0.034, 2013: 0.033, 2014: 0.031, 2015: 0.028,
  2016: 0.026, 2017: 0.029, 2018: 0.034, 2019: 0.03, 2020: 0.023, 2021: 0.021, 2022: 0.044, 2023: 0.054,
  2024: 0.05, 2025: 0.042, 2026: 0.044, 2027: 0.044,
};
export const rateLookup = (month: string) => ILLUSTRATIVE_RATES[Number(month.slice(0, 4))];

/** Illustrative price level by year relative to today (1.0). */
const PRICE_LEVEL: Record<number, number> = {
  2010: 0.42, 2011: 0.45, 2012: 0.49, 2013: 0.52, 2014: 0.56, 2015: 0.62, 2016: 0.72, 2017: 0.86, 2018: 0.84,
  2019: 0.88, 2020: 0.94, 2021: 1.1, 2022: 1.18, 2023: 1.06, 2024: 1.03, 2025: 1.0, 2026: 1.0,
};

const AREAS = [
  { name: 'Roncesvalles', lat: 43.646, lng: -79.449, pc: ['M6R 2L4', 'M6R 1Z9', 'M6R 2J3'], streets: ['Fermanagh Ave', 'Garden Ave', 'Galley Ave'], psf: 1150 },
  { name: 'Leslieville', lat: 43.664, lng: -79.33, pc: ['M4M 2X6', 'M4M 1J5', 'M4M 3B4'], streets: ['Pape Ave', 'Logan Ave', 'Carlaw Ave'], psf: 1050 },
  { name: 'Willowdale', lat: 43.77, lng: -79.413, pc: ['M2N 5T6', 'M2N 6K1', 'M2N 3B2'], streets: ['Kingsdale Ave', 'Ellerslie Ave', 'Churchill Ave'], psf: 900 },
  { name: 'Mimico', lat: 43.613, lng: -79.497, pc: ['M8V 1A3', 'M8V 2B9', 'M8V 3T7'], streets: ['Superior Ave', 'Mimico Ave', 'Lakeshore Blvd W'], psf: 880 },
  { name: 'Liberty Village', lat: 43.638, lng: -79.42, pc: ['M6K 3R2', 'M6K 0A1', 'M6K 3S1'], streets: ['East Liberty St', 'Western Battery Rd', 'Lynn Williams St'], psf: 1000 },
];

const FIRST = ['Priya', 'Daniel', 'Mei', 'Omar', 'Sofia', 'Liam', 'Aisha', 'Noah', 'Grace', 'Arjun', 'Chloe', 'Mateo', 'Hannah', 'Ravi', 'Elena', 'Kofi', 'Julia', 'Sam', 'Nadia', 'Ethan'];
const LAST = ['Shah', 'Nguyen', 'Chen', 'Haddad', 'Rossi', 'Walsh', 'Khan', 'Martin', 'Okafor', 'Patel', 'Tremblay', 'Silva', 'Kim', 'Novak', 'Bose', 'Mensah', 'Lopez', 'Fraser'];
const OTHER_BROKERAGES = ['Northline Realty', 'Harbourview Realty', 'Maple Key Real Estate'];

const pad = (n: number) => String(n).padStart(2, '0');

export function makeSample(asOf: string): { contacts: SampleContact[]; sales: SampleSale[] } {
  let seed = 20261204;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
  const asOfY = Number(asOf.slice(0, 4));
  const asOfM = Number(asOf.slice(5, 7));

  const typeFor = (area: string): SampleContact['propertyType'] =>
    area === 'Liberty Village' ? 'condo_apt' : area === 'Willowdale' ? pick(['detached', 'condo_apt', 'town']) : pick(['semi', 'detached', 'town', 'semi']);
  const sizeFor = (t: SampleContact['propertyType']) =>
    t === 'condo_apt' ? 550 + Math.round(rnd() * 500) : t === 'town' ? 1100 + Math.round(rnd() * 500) : t === 'semi' ? 1300 + Math.round(rnd() * 600) : 1700 + Math.round(rnd() * 900);
  const typeFactor = (t: string) => (t === 'detached' ? 1.12 : t === 'condo_apt' ? 0.95 : t === 'town' ? 0.92 : 1);

  const sales: SampleSale[] = [];
  for (const a of AREAS) {
    for (let i = 0; i < 90; i++) {
      const t = typeFor(a.name);
      const sqft = sizeFor(t);
      const monthsAgo = Math.floor(rnd() * 16);
      const d = new Date(Date.UTC(asOfY, asOfM - 1 - monthsAgo, 1 + Math.floor(rnd() * 27)));
      sales.push({
        soldPrice: Math.round((a.psf * typeFactor(t) * sqft * (0.9 + rnd() * 0.2)) / 1000) * 1000,
        closingDate: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
        latitude: a.lat + (rnd() - 0.5) * 0.012, longitude: a.lng + (rnd() - 0.5) * 0.016,
        propertyType: t, sqft, beds: t === 'condo_apt' ? 1 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 2),
      });
    }
  }

  const contacts: SampleContact[] = [];
  for (let i = 0; i < 160; i++) {
    const a = pick(AREAS);
    const t = typeFor(a.name);
    const sqft = sizeFor(t);
    const year = 2011 + Math.floor(rnd() * 15);
    const m = 1 + Math.floor(rnd() * 12);
    const hasDate = rnd() > 0.05;
    const closing = hasDate && (year < asOfY || (year === asOfY && m < asOfM)) ? `${year}-${pad(m)}-${pad(1 + Math.floor(rnd() * 27))}` : hasDate ? `${asOfY - 1}-${pad(m)}-15` : null;
    const level = PRICE_LEVEL[Number((closing ?? '2020').slice(0, 4))] ?? 1;
    const fn = FIRST[i % FIRST.length]!, ln = LAST[(i * 7) % LAST.length]!;
    const r = rnd();
    const listingEvent = r < 0.025 ? { type: 'expired' as const, ageDays: 3 + Math.floor(rnd() * 40), brokerage: pick(OTHER_BROKERAGES) }
      : r < 0.05 ? { type: 'listed' as const, ageDays: 1 + Math.floor(rnd() * 20), brokerage: pick(OTHER_BROKERAGES) }
      : r < 0.06 ? { type: 'terminated' as const, ageDays: 5 + Math.floor(rnd() * 30), brokerage: pick(OTHER_BROKERAGES) } : null;
    const unit = t === 'condo_apt' ? `${100 + Math.floor(rnd() * 1800)}-` : '';
    contacts.push({
      id: `c${i + 1}`,
      firstName: fn, lastName: ln,
      email: rnd() < 0.9 ? `${fn}.${ln}${i}@example.com`.toLowerCase() : null,
      phone: rnd() < 0.85 ? `+1416555${String(1000 + i).slice(-4)}` : null,
      address: `${unit}${10 + Math.floor(rnd() * 380)} ${pick(a.streets)}`,
      city: 'Toronto', postalCode: pick(a.pc), area: a.name,
      latitude: a.lat + (rnd() - 0.5) * 0.008, longitude: a.lng + (rnd() - 0.5) * 0.01,
      propertyType: t, sqft, beds: t === 'condo_apt' ? 1 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 2),
      closingDate: closing,
      purchasePrice: closing ? Math.round((a.psf * typeFactor(t) * sqft * level * (0.92 + rnd() * 0.16)) / 1000) * 1000 : null,
      expressConsent: rnd() < 0.16,
      opens60d: rnd() < 0.3 ? Math.floor(rnd() * 6) : 0,
      portalViews30d: rnd() < 0.12 ? 1 + Math.floor(rnd() * 3) : 0,
      positiveReplies90d: rnd() < 0.05 ? 1 : 0,
      saidMoving: rnd() < 0.05 ? true : rnd() < 0.08 ? false : null,
      daysSinceAgentContact: rnd() < 0.1 ? Math.floor(rnd() * 20) : null,
      cmaRequested: rnd() < 0.03,
      possiblyMoved: rnd() < 0.02,
      listingEvent,
    });
  }
  return { contacts, sales };
}
