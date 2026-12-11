import { cemPermission, type ConsentEvent, type WithdrawalEvent } from '../compliance/casl.js';
import { toISODate } from '../dates.js';

export type ReportStage = 'address' | 'searching' | 'review' | 'estimate' | 'moved' | 'permission' | 'mobile_access' | 'delivery' | 'ready';
export type ReportCandidate = {
  id: string; name: string; address: string | null; match: 'no_address' | 'searching' | 'help' | 'matched';
  estimate: boolean | null; moved: boolean; channel: 'email' | 'sms'; destination: boolean | null; approved: boolean;
  hold: boolean; consents: ConsentEvent[] | null; withdrawals: WithdrawalEvent[] | null;
};

export function reportStage(row: ReportCandidate, date = toISODate(new Date())): ReportStage {
  if (row.match === 'no_address') return 'address';
  if (row.match === 'searching') return 'searching';
  if (row.match === 'help') return 'review';
  if (row.moved) return 'moved';
  if (!row.estimate) return 'estimate';
  if (row.hold) return 'delivery';
  const consent = cemPermission(row.consents ?? [], row.withdrawals ?? [], row.channel, date);
  if (!row.destination || !consent.allowed || (row.channel === 'sms' && consent.basis !== 'express')) return 'permission';
  if (row.channel === 'sms' && !row.approved) return 'mobile_access';
  return 'ready';
}

export function workflowNext({ total, ready, searching, enabled, live, demo, paused }: {
  total: number; ready: number; searching: number; enabled: boolean; live: boolean; demo: boolean; paused: boolean;
}) {
  if (!total) return 'import';
  if (!live && !demo) return 'data';
  if (!ready) return searching ? 'waiting' : 'review';
  if (demo) return 'preview';
  if (paused) return 'delivery';
  return enabled ? 'monitor' : 'activate';
}
