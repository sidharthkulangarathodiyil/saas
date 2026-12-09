/**
 * Radar Report summary: the free lead-magnet output. Aggregates only, no names.
 */

import type { OutreachDecision } from '../compliance/outreach.js';
import type { EquityEstimate } from '../equity/estimate.js';
import type { RenewalEstimate } from '../renewal/estimate.js';

export interface RadarRow {
  hasValidAddress: boolean;
  renewal: RenewalEstimate;
  equity: EquityEstimate | null;
  outreach: OutreachDecision;
}

export interface RadarSummary {
  totalRows: number;
  validAddresses: number;
  withRenewalEstimate: number;
  renewingNext12m: number;
  renewingNext24m: number;
  renewalsByMonth: Record<string, number>;
  equityAtLeastThreshold: number;
  equityThreshold: number;
  callToday: number;
  reachableByEmailOrText: number;
  reachableByCallExempt: number;
  needsConsentRecovery: number;
  callNeedsDnclCheck: number;
}

export function summarizeRadar(rows: RadarRow[], equityThreshold = 250_000): RadarSummary {
  const byMonth: Record<string, number> = {};
  let withRenewal = 0, r12 = 0, r24 = 0, eq = 0, callToday = 0;
  let electronic = 0, callExempt = 0, recovery = 0, dncl = 0;

  for (const row of rows) {
    const m = row.renewal.monthsUntil;
    if (row.renewal.renewalMonth && m != null) {
      withRenewal += 1;
      if (m <= 24) byMonth[row.renewal.renewalMonth] = (byMonth[row.renewal.renewalMonth] ?? 0) + 1;
      if (m <= 12) r12 += 1;
      if (m <= 24) r24 += 1;
    }
    const hasEquity = !!row.equity && row.equity.equityMid >= equityThreshold;
    if (hasEquity) eq += 1;
    const reachable = row.outreach.primary !== 'none';
    if (m != null && m <= 12 && hasEquity && reachable) callToday += 1;

    if (row.outreach.allowed.includes('email') || row.outreach.allowed.includes('sms')) electronic += 1;
    if (row.outreach.allowed.includes('call')) callExempt += 1;
    if (row.outreach.needsConsentRecovery) recovery += 1;
    if (row.outreach.callNeedsDnclCheck) dncl += 1;
  }

  return {
    totalRows: rows.length,
    validAddresses: rows.filter((r) => r.hasValidAddress).length,
    withRenewalEstimate: withRenewal,
    renewingNext12m: r12,
    renewingNext24m: r24,
    renewalsByMonth: Object.fromEntries(Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b))),
    equityAtLeastThreshold: eq,
    equityThreshold,
    callToday,
    reachableByEmailOrText: electronic,
    reachableByCallExempt: callExempt,
    needsConsentRecovery: recovery,
    callNeedsDnclCheck: dncl,
  };
}
