/**
 * Reconciles an agent's past-client record with the property's sold history
 * from the feed.
 *
 * - Confirms or fills the closing date and price (better renewal/equity estimates).
 * - Detects a later sale, which usually means the client has moved
 *   (mark the ownership ended and re-check where they live now).
 */

import { daysBetween, parseISODate, type ISODate } from '../dates.js';

export interface SaleEvent {
  closingDate: ISODate;
  closingDateSource: 'close_date' | 'firm_date_plus_offset';
  soldPrice: number | null;
}

export interface OwnershipInput {
  agentClosingDate?: ISODate | null;
  agentPurchasePrice?: number | null;
  sales: SaleEvent[];
  /** Max days between agent and feed dates to treat them as the same transaction. */
  toleranceDays?: number;
}

export interface OwnershipResolution {
  closingDate: ISODate | null;
  purchasePrice: number | null;
  source: 'agent' | 'feed' | 'agent_confirmed_by_feed' | 'none';
  confidence: 'high' | 'medium' | 'low' | 'none';
  possiblyMoved: boolean;
  laterSaleDate: ISODate | null;
  note: string;
}

export function reconcileOwnership(input: OwnershipInput): OwnershipResolution {
  const tol = input.toleranceDays ?? 120;
  const sales = [...input.sales].sort((a, b) => a.closingDate.localeCompare(b.closingDate));

  if (input.agentClosingDate) {
    const agent = parseISODate(input.agentClosingDate);
    const same = sales.find((s) => Math.abs(daysBetween(agent, parseISODate(s.closingDate))) <= tol);
    const later = sales.filter((s) => daysBetween(agent, parseISODate(s.closingDate)) > tol).pop();

    if (same) {
      return {
        closingDate: input.agentClosingDate,
        purchasePrice: input.agentPurchasePrice ?? same.soldPrice,
        source: 'agent_confirmed_by_feed',
        confidence: 'high',
        possiblyMoved: !!later,
        laterSaleDate: later?.closingDate ?? null,
        note: later ? `Feed shows a later sale on ${later.closingDate}; client has likely moved.` : 'Agent record confirmed by sold history.',
      };
    }
    return {
      closingDate: input.agentClosingDate,
      purchasePrice: input.agentPurchasePrice ?? null,
      source: 'agent',
      confidence: 'medium',
      possiblyMoved: !!later,
      laterSaleDate: later?.closingDate ?? null,
      note: later
        ? `Feed shows a later sale on ${later.closingDate}; client has likely moved.`
        : sales.length ? 'Agent date not found in sold history (private sale, different property, or date typo); review.' : 'No sold history for this property.',
    };
  }

  const last = sales[sales.length - 1];
  if (last) {
    return {
      closingDate: last.closingDate,
      purchasePrice: input.agentPurchasePrice ?? last.soldPrice,
      source: 'feed',
      confidence: last.closingDateSource === 'close_date' ? 'medium' : 'low',
      possiblyMoved: false,
      laterSaleDate: null,
      note: last.closingDateSource === 'close_date'
        ? 'Closing date filled from sold history.'
        : 'Closing date estimated from the firm date; confirm with the client.',
    };
  }
  return { closingDate: null, purchasePrice: input.agentPurchasePrice ?? null, source: 'none', confidence: 'none', possiblyMoved: false, laterSaleDate: null, note: 'No closing date available.' };
}
