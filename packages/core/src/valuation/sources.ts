/**
 * "All estimates in one place", legally: combines LICENSED valuation sources
 * (our comps, licensed AVMs, agent CMA, index) plus estimates the homeowner
 * typed in themselves. Scraped third-party estimates are never accepted.
 *
 * Homeowner-reported estimates are shown back only to that homeowner, labelled
 * as theirs, and are never used in our own range or sent elsewhere.
 */

import type { Valuation } from './types.js';
import { pickBestValuation } from './types.js';

export interface HomeownerReportedEstimate {
  label: string;       // what the homeowner called it, e.g. "Website estimate I saw"
  amount: number;
  reportedOn: string;
}

export interface SourceLine {
  label: string;
  low: number | null;
  mid: number;
  high: number | null;
  kind: 'licensed' | 'agent' | 'homeowner_reported';
}

export interface MultiSourceView {
  primary: Valuation | null;
  lines: SourceLine[];
  /** Range covering all licensed/agent midpoints. */
  consensusLow: number | null;
  consensusHigh: number | null;
  /** (max - min) / median of licensed/agent midpoints; > 0.15 means sources disagree a lot. */
  spread: number | null;
  sourcesAgree: boolean | null;
}

const LABELS: Record<Valuation['method'], string> = {
  comparable_sales: 'Recent nearby sales',
  licensed_avm: 'Automated valuation',
  index_adjusted: 'Area price index',
  owner_adjusted: 'Adjusted with your updates',
  agent_cma: 'Your agent\'s market analysis',
};

export function buildMultiSourceView(valuations: Valuation[], homeownerReported: HomeownerReportedEstimate[] = []): MultiSourceView {
  const valid = valuations.filter((v) => v.low > 0 && v.low <= v.mid && v.mid <= v.high);
  const lines: SourceLine[] = valid.map((v) => ({
    label: LABELS[v.method],
    low: v.low, mid: v.mid, high: v.high,
    kind: v.method === 'agent_cma' ? 'agent' : 'licensed',
  }));
  for (const h of homeownerReported) {
    if (h.amount > 0) lines.push({ label: `${h.label} (entered by you)`, low: null, mid: h.amount, high: null, kind: 'homeowner_reported' });
  }

  const mids = valid.map((v) => v.mid).sort((a, b) => a - b);
  const median = mids.length ? (mids.length % 2 ? mids[(mids.length - 1) / 2]! : (mids[mids.length / 2 - 1]! + mids[mids.length / 2]!) / 2) : null;
  const spread = mids.length >= 2 && median ? (mids[mids.length - 1]! - mids[0]!) / median : null;

  return {
    primary: pickBestValuation(valid),
    lines,
    consensusLow: mids.length ? mids[0]! : null,
    consensusHigh: mids.length ? mids[mids.length - 1]! : null,
    spread,
    sourcesAgree: spread == null ? null : spread <= 0.15,
  };
}
