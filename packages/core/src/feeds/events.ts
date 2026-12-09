/**
 * Detects listing events on tracked properties by comparing the previous and
 * current state of a listing. Events drive agent alerts and are the training
 * labels for the move model ("listed within N months").
 */

import type { ListingRecord, ListingStatus } from './reso.js';

export type ListingEventType = 'listed' | 'price_change' | 'pending' | 'sold' | 'expired' | 'terminated' | 'withdrawn' | 'relisted';

export interface ListingEvent {
  type: ListingEventType;
  listingKey: string;
  date: string | null;
  byOwnBrokerage: boolean;
  detail?: string;
}

const OFF: ListingStatus[] = ['expired', 'terminated', 'withdrawn'];

function isOwn(listing: ListingRecord, ownBrokerages: string[]): boolean {
  const name = (listing.listingBrokerage ?? '').toLowerCase().trim();
  return !!name && ownBrokerages.some((b) => name === b.toLowerCase().trim());
}

export function diffListing(prev: ListingRecord | null, curr: ListingRecord, ownBrokerages: string[] = []): ListingEvent[] {
  const own = isOwn(curr, ownBrokerages);
  const ev = (type: ListingEventType, date: string | null, detail?: string): ListingEvent =>
    ({ type, listingKey: curr.listingKey, date, byOwnBrokerage: own, ...(detail ? { detail } : {}) });

  if (!prev) {
    if (curr.status === 'active') return [ev('listed', curr.listDate)];
    if (curr.status === 'sold') return [ev('sold', curr.closingDate)];
    return [];
  }

  const out: ListingEvent[] = [];
  if (prev.status !== curr.status) {
    if (curr.status === 'active') out.push(ev(OFF.includes(prev.status) ? 'relisted' : 'listed', curr.listDate));
    else if (curr.status === 'pending') out.push(ev('pending', null));
    else if (curr.status === 'sold') out.push(ev('sold', curr.closingDate));
    else if (curr.status === 'expired') out.push(ev('expired', curr.offMarketDate));
    else if (curr.status === 'terminated') out.push(ev('terminated', curr.offMarketDate));
    else if (curr.status === 'withdrawn') out.push(ev('withdrawn', curr.offMarketDate));
  }
  if (curr.status === 'active' && prev.listPrice != null && curr.listPrice != null && prev.listPrice !== curr.listPrice) {
    out.push(ev('price_change', null, `${prev.listPrice} -> ${curr.listPrice}`));
  }
  return out;
}

/** Alert priority for the agent's past client. */
export function alertPriority(e: ListingEvent): 'high' | 'medium' | 'low' {
  if (e.byOwnBrokerage) return 'low';
  if (e.type === 'expired' || e.type === 'terminated') return 'high';   // seller still wants to move
  if (e.type === 'listed' || e.type === 'relisted') return 'medium';    // listed with someone else
  return 'low';
}
