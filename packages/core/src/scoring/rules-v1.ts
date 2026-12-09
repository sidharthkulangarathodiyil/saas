/**
 * Move-likelihood score, version 1: transparent rules.
 *
 * Used until there are enough real outcomes (new MLS listings or recorded
 * conversions) to train the hazard model in packages/ml. Weights are
 * deliberately simple so agents can understand and trust the reasons.
 */

import type { Confidence } from '../renewal/estimate.js';

export interface ScoreInput {
  renewal?: { monthsUntil: number | null; confidence: Confidence } | null;
  equity?: { mid: number; percentMid: number; confidence: 'high' | 'medium' | 'low' } | null;
  yearsOwned?: number | null;
  engagement?: { opens60d?: number; portalViews30d?: number; positiveReplies90d?: number };
  checkin?: { moving12m?: boolean | null } | null;
  daysSinceAgentContact?: number | null;
  doNotContact?: boolean;
}

export interface Reason {
  key: string;
  text: string;
  points: number;
}

export interface ScoreResult {
  score: number | null;
  reasons: Reason[];
  allSignals: Reason[];
  excludedReason?: string;
  modelVersion: 'rules_v1';
}

const CONFIDENCE_WEIGHT: Record<Confidence, number> = { high: 1, medium: 0.85, low: 0.6, none: 0 };
const EQUITY_WEIGHT = { high: 1, medium: 0.85, low: 0.6 } as const;

function money(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  return `$${Math.round(n / 1000)}k`;
}

export function scoreRulesV1(input: ScoreInput): ScoreResult {
  if (input.doNotContact) {
    return { score: null, reasons: [], allSignals: [], excludedReason: 'Do not contact', modelVersion: 'rules_v1' };
  }
  const s: Reason[] = [];

  const r = input.renewal;
  if (r && r.monthsUntil != null && r.monthsUntil >= 0) {
    const w = CONFIDENCE_WEIGHT[r.confidence];
    if (r.monthsUntil <= 6) s.push({ key: 'renewal_6m', text: `Mortgage renewal in ~${r.monthsUntil} months`, points: Math.round(30 * w) });
    else if (r.monthsUntil <= 12) s.push({ key: 'renewal_12m', text: `Mortgage renewal in ~${r.monthsUntil} months`, points: Math.round(20 * w) });
    else if (r.monthsUntil <= 18) s.push({ key: 'renewal_18m', text: `Mortgage renewal in ~${r.monthsUntil} months`, points: Math.round(8 * w) });
  }

  const e = input.equity;
  if (e) {
    const w = EQUITY_WEIGHT[e.confidence];
    if (e.mid >= 250_000) s.push({ key: 'equity_250k', text: `Estimated equity ~${money(e.mid)}`, points: Math.round(15 * w) });
    if (e.percentMid >= 0.4) s.push({ key: 'equity_40pct', text: `Equity ~${Math.round(e.percentMid * 100)}% of value`, points: Math.round(10 * w) });
  }

  if (input.yearsOwned != null && input.yearsOwned >= 7) {
    s.push({ key: 'tenure_7y', text: `Owned ${Math.floor(input.yearsOwned)} years`, points: 10 });
  }

  const eng = input.engagement ?? {};
  if ((eng.opens60d ?? 0) >= 3) s.push({ key: 'opens', text: `Opened ${eng.opens60d} updates in 60 days`, points: 10 });
  if ((eng.portalViews30d ?? 0) >= 1) s.push({ key: 'portal', text: 'Viewed their home page this month', points: 10 });
  if ((eng.positiveReplies90d ?? 0) >= 1) s.push({ key: 'reply', text: 'Replied positively recently', points: 10 });

  if (input.checkin?.moving12m === true) s.push({ key: 'checkin_moving', text: 'Said they may move within 12 months', points: 35 });
  if (input.checkin?.moving12m === false) s.push({ key: 'checkin_staying', text: 'Said they are not moving', points: -30 });

  if (input.daysSinceAgentContact != null && input.daysSinceAgentContact < 14) {
    s.push({ key: 'cooldown', text: 'Contacted in the last 2 weeks', points: -15 });
  }

  const total = s.reduce((sum, x) => sum + x.points, 0);
  const score = Math.max(0, Math.min(100, total));
  const reasons = s.filter((x) => x.points > 0).sort((a, b) => b.points - a.points).slice(0, 3);
  return { score, reasons, allSignals: s, modelVersion: 'rules_v1' };
}
