/**
 * CASL (Canada's Anti-Spam Legislation) permission checks for commercial
 * electronic messages (CEMs): email, SMS and similar messages.
 *
 * Rules encoded here (from CASL s. 10 and CRTC guidance):
 * - Express consent has no expiry until withdrawn.
 * - Implied consent from an existing business relationship (EBR) based on a
 *   purchase/lease or acceptance of a business opportunity lasts 2 years from
 *   that transaction.
 * - EBR based on a written contract: while it is in effect and 2 years after it ends.
 * - EBR based on an inquiry or application: 6 months.
 * - Personal and family relationships are exemptions with narrow definitions;
 *   we only allow them with an explicit, per-contact attestation by the agent.
 * - A message that asks for consent is itself a CEM, so it needs a valid basis.
 * - Unsubscribe requests must be given effect within 10 business days.
 *
 * This encodes rules for product behaviour. It is not legal advice; have
 * counsel review before launch.
 */

import { addMonths, isBefore, parseISODate, toISODate, type ISODate } from '../dates.js';

export type Channel = 'email' | 'sms';

export type ConsentBasis =
  | 'express'
  | 'implied_ebr_transaction'
  | 'implied_ebr_contract'
  | 'implied_inquiry'
  | 'personal_relationship'
  | 'family_relationship';

export interface ConsentEvent {
  basis: ConsentBasis;
  channel: Channel | 'all';
  /**
   * Express: date obtained. Transaction: transaction (closing) date.
   * Contract: contract end date (ignored while contractInEffect is true).
   * Inquiry: inquiry date. Personal/family: attestation date.
   */
  date: ISODate;
  contractInEffect?: boolean;
  evidenceRef?: string;
}

export interface WithdrawalEvent {
  channel: Channel | 'all';
  date: ISODate;
}

export interface CemPermission {
  allowed: boolean;
  basis: ConsentBasis | null;
  /** Last date a message may be sent on this basis (null = no expiry). */
  expiresOn: ISODate | null;
  requiresAttestation: boolean;
  reason: string;
}

export const IMPLIED_TRANSACTION_MONTHS = 24;
export const IMPLIED_CONTRACT_MONTHS = 24;
export const IMPLIED_INQUIRY_MONTHS = 6;
export const UNSUBSCRIBE_BUSINESS_DAYS = 10;

const appliesTo = (c: Channel | 'all', channel: Channel) => c === 'all' || c === channel;

function expiryOf(e: ConsentEvent): Date | null {
  const d = parseISODate(e.date);
  switch (e.basis) {
    case 'express':
    case 'personal_relationship':
    case 'family_relationship':
      return null;
    case 'implied_ebr_transaction':
      return addMonths(d, IMPLIED_TRANSACTION_MONTHS);
    case 'implied_ebr_contract':
      return e.contractInEffect ? null : addMonths(d, IMPLIED_CONTRACT_MONTHS);
    case 'implied_inquiry':
      return addMonths(d, IMPLIED_INQUIRY_MONTHS);
  }
}

export function cemPermission(
  consents: ConsentEvent[],
  withdrawals: WithdrawalEvent[],
  channel: Channel,
  asOfISO: ISODate,
): CemPermission {
  const asOf = parseISODate(asOfISO);

  const lastWithdrawal = withdrawals
    .filter((w) => appliesTo(w.channel, channel) && !isBefore(asOf, parseISODate(w.date)))
    .map((w) => parseISODate(w.date))
    .sort((a, b) => b.getTime() - a.getTime())[0];

  const candidates = consents
    .filter((c) => appliesTo(c.channel, channel))
    .filter((c) => !isBefore(asOf, parseISODate(c.date)) || (c.basis === 'implied_ebr_contract' && c.contractInEffect))
    .filter((c) => {
      // After a withdrawal, only express consent given later re-enables messages.
      if (!lastWithdrawal) return true;
      return c.basis === 'express' && isBefore(lastWithdrawal, parseISODate(c.date));
    })
    .map((c) => ({ c, expiry: expiryOf(c) }))
    .filter(({ expiry }) => expiry === null || !isBefore(expiry, asOf));

  if (candidates.length === 0) {
    return {
      allowed: false, basis: null, expiresOn: null, requiresAttestation: false,
      reason: lastWithdrawal ? 'Recipient unsubscribed; only new express consent re-enables messages.' : 'No valid consent. Emails and texts, including consent requests, are not allowed.',
    };
  }

  const rank = (b: ConsentBasis) =>
    b === 'express' ? 0 : b === 'personal_relationship' || b === 'family_relationship' ? 2 : 1;
  candidates.sort((a, b) => {
    const r = rank(a.c.basis) - rank(b.c.basis);
    if (r !== 0) return r;
    const ea = a.expiry?.getTime() ?? Infinity;
    const eb = b.expiry?.getTime() ?? Infinity;
    return eb - ea;
  });

  const best = candidates[0]!;
  const needsAttestation = best.c.basis === 'personal_relationship' || best.c.basis === 'family_relationship';
  return {
    allowed: true,
    basis: best.c.basis,
    expiresOn: best.expiry ? toISODate(best.expiry) : null,
    requiresAttestation: needsAttestation,
    reason: needsAttestation
      ? 'Allowed under a personal/family relationship exemption attested by the agent. Narrow exemption; review regularly.'
      : best.expiry
        ? `Implied consent valid until ${toISODate(best.expiry)}. Ask for express consent before then.`
        : 'Express consent on file.',
  };
}

/** Latest date an unsubscribe must take effect (weekends skipped; statutory holidays not modelled, so act sooner). */
export function unsubscribeDeadline(requestDateISO: ISODate): ISODate {
  const d = parseISODate(requestDateISO);
  let added = 0;
  while (added < UNSUBSCRIBE_BUSINESS_DAYS) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  return toISODate(d);
}
