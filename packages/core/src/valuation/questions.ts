/**
 * "Make it accurate": which question to ask the owner next.
 * Ask only what changes the value, biggest effect first, never more than 3 per visit.
 */
export type HomeType = 'detached' | 'semi' | 'town' | 'condo';

export interface KnownFacts {
  homeType?: HomeType; beds?: number; baths?: number; sqft?: number;
  basementFinished?: boolean; workSinceLastSale?: string[]; purchaseYear?: number; purchasePrice?: number;
  /** Where each fact came from; owner answers override the feed. */
  source?: Partial<Record<keyof Omit<KnownFacts, 'source'>, 'feed' | 'owner'>>;
}

export type QuestionId = 'homeType' | 'beds' | 'baths' | 'basementFinished' | 'workSinceLastSale' | 'sqft';

const ORDER: QuestionId[] = ['homeType', 'beds', 'baths', 'basementFinished', 'workSinceLastSale', 'sqft'];

export function relevant(q: QuestionId, f: KnownFacts): boolean {
  if (q === 'basementFinished') return f.homeType !== 'condo';
  return true;
}

export function nextQuestions(f: KnownFacts, askedThisVisit: number, max = 3): QuestionId[] {
  const left = Math.max(0, max - askedThisVisit);
  return ORDER.filter((q) => relevant(q, f) && f[q] === undefined).slice(0, left);
}

/** Owner answer wins over the feed, and is tagged so the agent sees what changed. */
export function applyOwnerAnswer<K extends QuestionId>(f: KnownFacts, q: K, value: KnownFacts[K]): KnownFacts {
  return { ...f, [q]: value, source: { ...f.source, [q]: 'owner' } };
}

/** Range half-width as a share of the value: narrows as key facts become known. */
export function rangeHalfWidth(f: KnownFacts, comps: number): number {
  let w = comps >= 6 ? 0.06 : comps >= 3 ? 0.09 : 0.14;
  for (const q of ['homeType', 'beds', 'baths'] as const) if (f[q] === undefined) w += 0.03;
  if (f.homeType !== 'condo' && f.basementFinished === undefined) w += 0.015;
  if (f.workSinceLastSale === undefined) w += 0.015;
  return Math.min(w, 0.25);
}
