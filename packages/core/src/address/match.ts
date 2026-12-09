/**
 * Canadian address normalization and matching, used to link an agent's
 * past-client records to feed properties.
 *
 * Matching is conservative: postal code and civic number must agree, units
 * must agree when either side has one, and the street name must be very
 * similar. Anything below the auto-match threshold goes to human review.
 */

const SUFFIX: Record<string, string> = {
  STREET: 'ST', AVENUE: 'AVE', AV: 'AVE', ROAD: 'RD', DRIVE: 'DR', BOULEVARD: 'BLVD', CRESCENT: 'CRES',
  COURT: 'CRT', CT: 'CRT', PLACE: 'PL', TERRACE: 'TERR', CIRCLE: 'CIR', PARKWAY: 'PKY', PKWY: 'PKY',
  TRAIL: 'TRL', SQUARE: 'SQ', HEIGHTS: 'HTS', HIGHWAY: 'HWY', GARDENS: 'GDNS', GROVE: 'GR', LANE: 'LANE',
};
const DIRECTION: Record<string, string> = { NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };

export interface NormalizedAddress {
  streetNumber: string;
  streetName: string;
  unit: string | null;
  postalCode: string;
}

const clean = (s: string) => s.toUpperCase().replace(/[.,']/g, ' ').replace(/\s+/g, ' ').trim();

function normalizeStreetName(name: string): string {
  return clean(name)
    .split(' ')
    .map((t) => SUFFIX[t] ?? DIRECTION[t] ?? t)
    .join(' ');
}

/**
 * Parses a single-line address such as "4-12 Main Street", "12 Main St Unit 4",
 * "#1203 - 88 Harbour St", "Apt 4, 12 Main Street".
 */
export function parseAddressLine(line: string, postalCode: string): NormalizedAddress | null {
  let s = clean(line);
  let unit: string | null = null;

  const unitWord = /\b(?:UNIT|APT|APARTMENT|SUITE|STE|PH)\s*#?\s*([A-Z0-9]+)\b/.exec(s);
  if (unitWord) {
    unit = unitWord[1]!;
    s = s.replace(unitWord[0], ' ').replace(/\s+/g, ' ').trim();
  }
  const hash = /#\s*([A-Z0-9]+)/.exec(s);
  if (!unit && hash) {
    unit = hash[1]!;
    s = s.replace(hash[0], ' ').replace(/\s+/g, ' ').trim();
  }
  // Canadian "unit-civic" form: 4-12 MAIN ST, 1203 - 88 HARBOUR ST
  const dash = /^([A-Z0-9]+)\s*-\s*(\d+[A-Z]?)\s+(.+)$/.exec(s);
  if (dash) {
    if (!unit) unit = dash[1]!;
    s = `${dash[2]} ${dash[3]}`;
  }
  s = s.replace(/^[-\s]+/, '');
  const m = /^(\d+[A-Z]?)\s+(.+)$/.exec(s);
  if (!m) return null;
  const pc = postalCode.toUpperCase().replace(/\s+/g, '');
  return {
    streetNumber: m[1]!,
    streetName: normalizeStreetName(m[2]!),
    unit: unit ? unit.replace(/^0+(?=\d)/, '') : null,
    postalCode: pc.length === 6 ? `${pc.slice(0, 3)} ${pc.slice(3)}` : pc,
  };
}

export function normalizeParts(streetNumber: string, streetName: string, unit: string | null, postalCode: string): NormalizedAddress {
  const pc = postalCode.toUpperCase().replace(/\s+/g, '');
  return {
    streetNumber: clean(streetNumber),
    streetName: normalizeStreetName(streetName),
    unit: unit ? clean(unit).replace(/^0+(?=\d)/, '') : null,
    postalCode: pc.length === 6 ? `${pc.slice(0, 3)} ${pc.slice(3)}` : pc,
  };
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length]![b.length]!;
}

export function similarity(a: string, b: string): number {
  if (!a && !b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

export interface MatchResult {
  score: number;
  decision: 'auto_match' | 'review' | 'no_match';
  reason: string;
}

export const AUTO_MATCH = 0.92;
export const REVIEW = 0.75;

export function matchAddresses(a: NormalizedAddress, b: NormalizedAddress): MatchResult {
  if (a.postalCode !== b.postalCode) return { score: 0, decision: 'no_match', reason: 'Postal codes differ' };
  if (a.streetNumber !== b.streetNumber) return { score: 0, decision: 'no_match', reason: 'Civic numbers differ' };
  if ((a.unit || b.unit) && a.unit !== b.unit) {
    return a.unit && b.unit
      ? { score: 0, decision: 'no_match', reason: 'Units differ' }
      : { score: 0.7, decision: 'review', reason: 'Unit missing on one side' };
  }
  const sim = similarity(a.streetName, b.streetName);
  const score = Math.round(sim * 1000) / 1000;
  if (score >= AUTO_MATCH) return { score, decision: 'auto_match', reason: 'Postal code, civic number and street match' };
  if (score >= REVIEW) return { score, decision: 'review', reason: 'Street names similar; confirm' };
  return { score, decision: 'no_match', reason: 'Street names differ' };
}
