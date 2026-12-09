/**
 * Phone call permission under the CRTC Unsolicited Telecommunications Rules.
 *
 * Live voice calls are outside CASL but inside the Unsolicited
 * Telecommunications Rules (National DNCL Rules + Telemarketing Rules).
 * National DNCL exemptions used here (existing business relationship):
 * - purchase, lease or rental in the last 18 months
 * - written contract still in effect or expired within the last 18 months
 * - inquiry or application in the last 6 months
 * - express consent to be called
 * Outside these, the agent's brokerage must check the number against the
 * National DNCL before calling. Internal do-not-call requests always block.
 *
 * Exempt calls still have to follow the Telemarketing Rules (calling hours,
 * identification, keeping an internal do-not-call list).
 */

import { addMonths, isBefore, parseISODate, toISODate, type ISODate } from '../dates.js';

export type CallStatus = 'blocked' | 'exempt' | 'check_national_dncl';

export interface CallContext {
  asOf: ISODate;
  lastTransactionDate?: ISODate | null;
  contractEndDate?: ISODate | null;
  contractInEffect?: boolean;
  lastInquiryDate?: ISODate | null;
  expressCallConsentDate?: ISODate | null;
  onInternalDoNotCallList?: boolean;
}

export interface CallPermission {
  status: CallStatus;
  exemptUntil: ISODate | null;
  reason: string;
}

export const DNCL_EBR_TRANSACTION_MONTHS = 18;
export const DNCL_EBR_INQUIRY_MONTHS = 6;

export function callPermission(ctx: CallContext): CallPermission {
  if (ctx.onInternalDoNotCallList) {
    return { status: 'blocked', exemptUntil: null, reason: 'Contact asked not to be called (internal do-not-call list).' };
  }
  const asOf = parseISODate(ctx.asOf);
  if (ctx.expressCallConsentDate && !isBefore(asOf, parseISODate(ctx.expressCallConsentDate))) {
    return { status: 'exempt', exemptUntil: null, reason: 'Express consent to be called on file.' };
  }
  if (ctx.contractInEffect) {
    return { status: 'exempt', exemptUntil: null, reason: 'Written contract in effect.' };
  }

  const windows: Date[] = [];
  if (ctx.lastTransactionDate) windows.push(addMonths(parseISODate(ctx.lastTransactionDate), DNCL_EBR_TRANSACTION_MONTHS));
  if (ctx.contractEndDate) windows.push(addMonths(parseISODate(ctx.contractEndDate), DNCL_EBR_TRANSACTION_MONTHS));
  if (ctx.lastInquiryDate) windows.push(addMonths(parseISODate(ctx.lastInquiryDate), DNCL_EBR_INQUIRY_MONTHS));
  const latest = windows.sort((a, b) => b.getTime() - a.getTime())[0];

  if (latest && !isBefore(latest, asOf)) {
    return { status: 'exempt', exemptUntil: toISODate(latest), reason: `Existing business relationship exemption until ${toISODate(latest)}.` };
  }
  return {
    status: 'check_national_dncl',
    exemptUntil: null,
    reason: 'No current exemption. Check the number against the National DNCL (brokerage subscription) before calling.',
  };
}

/**
 * Telemarketing Rules calling hours, in the called person's local time:
 * weekdays 9:00-21:30, weekends 10:00-18:00. Verify against current CRTC rules.
 */
export function withinCallingHours(localDayOfWeek: number, localMinutesFromMidnight: number): boolean {
  const weekend = localDayOfWeek === 0 || localDayOfWeek === 6;
  return weekend
    ? localMinutesFromMidnight >= 600 && localMinutesFromMidnight < 1080
    : localMinutesFromMidnight >= 540 && localMinutesFromMidnight < 1290;
}
