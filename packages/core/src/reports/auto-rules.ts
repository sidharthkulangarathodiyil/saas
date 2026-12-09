/**
 * Auto reports: which report each person gets this month, if any.
 */
export interface AutoSettings { ownersHomeReport: boolean; viewedAreaReport: boolean; savedSearchAreaReport: boolean; everyMonths: number }

export interface PersonForReports {
  addedAt: string;               // ISO datetime
  canEmail: boolean;             // already decided by the CASL check
  ownsHome: boolean;
  homeReportPaused?: boolean;    // e.g. home sold, waiting for the agent
  mostViewedArea?: string;
  savedSearchArea?: string;
  lastReportAt?: string;         // ISO datetime
}

export type ReportPick = { kind: 'home' } | { kind: 'area'; area: string; from: 'viewed' | 'saved_search' } | { kind: 'none'; why: string };

const HOUR = 3600_000;

export function pickReport(p: PersonForReports, s: AutoSettings, now: Date): ReportPick {
  if (!p.canEmail) return { kind: 'none', why: 'no_permission' };
  if (now.getTime() - Date.parse(p.addedAt) < 24 * HOUR) return { kind: 'none', why: 'grace_24h' };
  if (p.lastReportAt) {
    const last = new Date(p.lastReportAt);
    const due = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + s.everyMonths, 1));
    if (now < due) return { kind: 'none', why: 'not_due' };
  }
  if (p.ownsHome) {
    if (p.homeReportPaused) return { kind: 'none', why: 'home_paused' };
    return s.ownersHomeReport ? { kind: 'home' } : { kind: 'none', why: 'rule_off' };
  }
  if (s.savedSearchAreaReport && p.savedSearchArea) return { kind: 'area', area: p.savedSearchArea, from: 'saved_search' };
  if (s.viewedAreaReport && p.mostViewedArea) return { kind: 'area', area: p.mostViewedArea, from: 'viewed' };
  return { kind: 'none', why: 'nothing_to_send' };
}
