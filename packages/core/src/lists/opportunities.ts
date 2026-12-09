/**
 * Opportunity lists for the agent dashboard (Homebot's "Opportunity Lists",
 * Homsie's "Getting ready to move"), each sorted by score.
 */

import type { ListingEventType } from '../feeds/events.js';

export interface ContactSnapshot {
  contactId: string;
  score: number | null;
  renewalMonthsUntil: number | null;
  renewalConfidence: 'high' | 'medium' | 'low' | 'none';
  equityMid: number | null;
  equityPercentMid: number | null;
  latestListingEvent?: { type: ListingEventType; byOwnBrokerage: boolean; ageDays: number } | null;
  possiblyMoved: boolean;
  needsConsentRecovery: boolean;
  cmaRequested: boolean;
  saidMoving: boolean;
  opens60d: number;
  doNotContact: boolean;
}

export type OpportunityList =
  | 'listing_expired' | 'listed_elsewhere' | 'said_moving' | 'cma_requested'
  | 'renewing_6m' | 'renewing_12m' | 'equity_rich' | 'likely_to_move'
  | 'highly_engaged' | 'moved' | 'needs_consent';

export const LIST_LABELS: Record<OpportunityList, string> = {
  listing_expired: 'Listing expired or terminated',
  listed_elsewhere: 'Listed with another brokerage',
  said_moving: 'Said they may move',
  cma_requested: 'Asked for a home valuation',
  renewing_6m: 'Renewing within 6 months',
  renewing_12m: 'Renewing in 7-12 months',
  equity_rich: 'Equity-rich',
  likely_to_move: 'Likely to move',
  highly_engaged: 'Highly engaged',
  moved: 'Probably moved (update address)',
  needs_consent: 'Needs consent before emailing',
};

export function buildOpportunityLists(snaps: ContactSnapshot[], likelyThreshold = 60): Record<OpportunityList, string[]> {
  const lists = Object.fromEntries(Object.keys(LIST_LABELS).map((k) => [k, [] as ContactSnapshot[]])) as Record<OpportunityList, ContactSnapshot[]>;

  for (const s of snaps) {
    if (s.doNotContact) continue;
    const ev = s.latestListingEvent;
    if (ev && !ev.byOwnBrokerage && (ev.type === 'expired' || ev.type === 'terminated') && ev.ageDays <= 60) lists.listing_expired.push(s);
    if (ev && !ev.byOwnBrokerage && (ev.type === 'listed' || ev.type === 'relisted') && ev.ageDays <= 30) lists.listed_elsewhere.push(s);
    if (s.saidMoving) lists.said_moving.push(s);
    if (s.cmaRequested) lists.cma_requested.push(s);
    const m = s.renewalMonthsUntil;
    if (m != null && m >= 0 && s.renewalConfidence !== 'none') {
      if (m <= 6) lists.renewing_6m.push(s);
      else if (m <= 12) lists.renewing_12m.push(s);
    }
    if ((s.equityMid ?? 0) >= 250_000 || (s.equityPercentMid ?? 0) >= 0.5) lists.equity_rich.push(s);
    if ((s.score ?? 0) >= likelyThreshold) lists.likely_to_move.push(s);
    if (s.opens60d >= 3) lists.highly_engaged.push(s);
    if (s.possiblyMoved) lists.moved.push(s);
    if (s.needsConsentRecovery) lists.needs_consent.push(s);
  }

  const out = {} as Record<OpportunityList, string[]>;
  for (const [k, v] of Object.entries(lists) as [OpportunityList, ContactSnapshot[]][]) {
    out[k] = v.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map((s) => s.contactId);
  }
  return out;
}
