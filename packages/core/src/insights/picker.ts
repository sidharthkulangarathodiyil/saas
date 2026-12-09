/**
 * Chooses the lead block of a homeowner's monthly update. First match wins.
 */

export type LeadInsight = 'renewal' | 'equity_milestone' | 'value_change' | 'anniversary' | 'market';

export interface InsightInput {
  renewalMonthsUntil: number | null;
  renewalConfirmed: boolean;
  equityMilestoneCrossed: boolean;
  valueChangePctMoM: number | null;
  isPurchaseAnniversaryMonth: boolean;
}

export function pickLeadInsight(i: InsightInput): LeadInsight {
  if (i.renewalMonthsUntil != null && i.renewalMonthsUntil >= 0 && i.renewalMonthsUntil <= 6) return 'renewal';
  if (i.equityMilestoneCrossed) return 'equity_milestone';
  if (i.valueChangePctMoM != null && Math.abs(i.valueChangePctMoM) >= 0.03) return 'value_change';
  if (i.isPurchaseAnniversaryMonth) return 'anniversary';
  return 'market';
}

/** Equity milestones every $50k. Returns the milestone crossed since last month, if any. */
export function equityMilestoneCrossed(previousMid: number | null, currentMid: number, step = 50_000): number | null {
  if (previousMid == null || currentMid <= previousMid) return null;
  const before = Math.floor(previousMid / step);
  const after = Math.floor(currentMid / step);
  return after > before && after > 0 ? after * step : null;
}
