/**
 * Assembles the monthly home update (Homebot's "Home Digest", Homsie's
 * monthly update) as structured blocks for the email/SMS/portal templates.
 *
 * Feed rules are applied per surface: if a feed-derived value can't appear in
 * email under the agreement, the email shows a "view your home value" link to
 * the logged-in portal instead of the number.
 */

import type { AreaStats } from '../market/temperature.js';
import type { EquityEstimate } from '../equity/estimate.js';
import type { EquityOptions } from '../affordability/equity-explorer.js';
import type { MultiSourceView } from '../valuation/sources.js';
import type { RenewalEstimate } from '../renewal/estimate.js';
import { pickLeadInsight, equityMilestoneCrossed, type LeadInsight } from '../insights/picker.js';

export type DigestSurface = 'email' | 'sms' | 'vow_portal';

export type Block =
  | { kind: 'value'; low: number; mid: number; high: number; sources: number; sourcesAgree: boolean | null; changePctMoM: number | null }
  | { kind: 'value_link'; text: string }
  | { kind: 'equity'; low: number; mid: number; high: number; milestone: number | null; assumptionsVisible: true }
  | { kind: 'renewal'; month: string; monthsUntil: number; confidence: string; confirmed: boolean }
  | { kind: 'market'; temperature: string; snlr: number; medianSaleToList: number | null }
  | { kind: 'market_link'; text: string }
  | { kind: 'equity_explorer'; helocLimit: number; cashOutRefinanceMax: number; netSaleProceeds: number; penaltyNote: string }
  | { kind: 'checkin'; questionKey: CheckinKey; text: string }
  | { kind: 'cta'; text: string };

export type CheckinKey = 'renewal_month' | 'moving_12m' | 'renovations' | 'mortgage_balance';

const CHECKIN_TEXT: Record<CheckinKey, string> = {
  renewal_month: 'When does your mortgage term end? (Month and year is enough.)',
  moving_12m: 'Are you thinking about moving in the next 12 months?',
  renovations: 'Have you renovated since you bought? It can change your estimate.',
  mortgage_balance: 'Want a sharper equity estimate? Add your approximate mortgage balance.',
};

export interface DigestInput {
  surface: DigestSurface;
  values: MultiSourceView;
  /** Whether feed-derived values/stats may be shown on this surface (from canShow). */
  feedValueAllowed: boolean;
  feedMarketAllowed: boolean;
  valueIsFeedDerived: boolean;
  valueChangePctMoM: number | null;
  equity: EquityEstimate | null;
  previousEquityMid: number | null;
  renewal: RenewalEstimate;
  market: AreaStats | null;
  explorer: EquityOptions | null;
  isPurchaseAnniversaryMonth: boolean;
  /** Check-in questions answered or asked in the last 90 days. */
  recentCheckins: CheckinKey[];
  portalUrl: string;
}

export interface Digest {
  leadInsight: LeadInsight;
  blocks: Block[];
}

export function pickCheckin(renewal: RenewalEstimate, equity: EquityEstimate | null, recent: CheckinKey[]): CheckinKey | null {
  const order: CheckinKey[] = [];
  if (renewal.source !== 'confirmed') order.push('renewal_month');
  order.push('moving_12m', 'renovations');
  if (equity && equity.confidence !== 'high') order.push('mortgage_balance');
  return order.find((k) => !recent.includes(k)) ?? null;
}

export function buildDigest(i: DigestInput): Digest {
  const milestone = i.equity ? equityMilestoneCrossed(i.previousEquityMid, i.equity.equityMid) : null;
  const leadInsight = pickLeadInsight({
    renewalMonthsUntil: i.renewal.monthsUntil,
    renewalConfirmed: i.renewal.source === 'confirmed',
    equityMilestoneCrossed: milestone != null,
    valueChangePctMoM: i.valueChangePctMoM,
    isPurchaseAnniversaryMonth: i.isPurchaseAnniversaryMonth,
  });

  const blocks: Block[] = [];
  const p = i.values.primary;
  const valueVisible = p && (!i.valueIsFeedDerived || i.feedValueAllowed);

  if (p && valueVisible) {
    blocks.push({ kind: 'value', low: p.low, mid: p.mid, high: p.high, sources: i.values.lines.filter((l) => l.kind !== 'homeowner_reported').length, sourcesAgree: i.values.sourcesAgree, changePctMoM: i.valueChangePctMoM });
  } else if (p) {
    blocks.push({ kind: 'value_link', text: `See your home's estimated value and recent nearby sales: ${i.portalUrl}` });
  }

  // Equity depends on the value; hide it with the value.
  if (i.equity && valueVisible) {
    blocks.push({ kind: 'equity', low: i.equity.equityLow, mid: i.equity.equityMid, high: i.equity.equityHigh, milestone, assumptionsVisible: true });
  }

  if (i.renewal.renewalMonth && i.renewal.monthsUntil != null && i.renewal.monthsUntil <= 24) {
    blocks.push({ kind: 'renewal', month: i.renewal.renewalMonth, monthsUntil: i.renewal.monthsUntil, confidence: i.renewal.confidence, confirmed: i.renewal.source === 'confirmed' });
  }

  if (i.market?.snlr != null && i.market.temperature) {
    if (i.feedMarketAllowed) blocks.push({ kind: 'market', temperature: i.market.temperature, snlr: i.market.snlr, medianSaleToList: i.market.medianSaleToList });
    else blocks.push({ kind: 'market_link', text: `See what's selling near you: ${i.portalUrl}` });
  }

  if (i.explorer && valueVisible && i.surface !== 'sms') {
    blocks.push({ kind: 'equity_explorer', helocLimit: i.explorer.helocLimit, cashOutRefinanceMax: i.explorer.cashOutRefinanceMax, netSaleProceeds: i.explorer.netSaleProceeds, penaltyNote: i.explorer.penaltyNote });
  }

  const q = pickCheckin(i.renewal, i.equity, i.recentCheckins);
  if (q) blocks.push({ kind: 'checkin', questionKey: q, text: CHECKIN_TEXT[q] });
  blocks.push({ kind: 'cta', text: 'Want a detailed valuation or a quick chat about your options? Reply or book a call.' });

  // Lead block first.
  const leadKind: Record<LeadInsight, Block['kind'][]> = {
    renewal: ['renewal'], equity_milestone: ['equity'], value_change: ['value', 'value_link'],
    anniversary: ['value', 'value_link'], market: ['market', 'market_link', 'value', 'value_link'],
  };
  const firstIdx = blocks.findIndex((b) => leadKind[leadInsight].includes(b.kind));
  if (firstIdx > 0) blocks.unshift(...blocks.splice(firstIdx, 1));

  if (i.surface === 'sms') return { leadInsight, blocks: blocks.slice(0, 2) };
  return { leadInsight, blocks };
}
