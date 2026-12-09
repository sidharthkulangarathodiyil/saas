/**
 * Picks the outreach channel the agent may legally use for a contact.
 *
 * Addressed physical mail is outside CASL and the National DNCL Rules, so it
 * is the compliant way to reach past clients whose implied consent has expired:
 * a postcard with a QR code lets the homeowner opt in (express consent) on the
 * portal. Privacy law (PIPEDA and provincial equivalents) still applies.
 */

import type { CallPermission } from './dncl.js';
import type { CemPermission } from './casl.js';

export type OutreachChannel = 'email' | 'sms' | 'call' | 'mail' | 'none';

export interface OutreachInput {
  email: CemPermission | null;
  sms: CemPermission | null;
  call: CallPermission | null;
  hasEmail: boolean;
  hasMobile: boolean;
  hasPhone: boolean;
  hasMailingAddress: boolean;
  doNotContact?: boolean;
}

export interface OutreachDecision {
  primary: OutreachChannel;
  allowed: OutreachChannel[];
  /** True when electronic messaging is not allowed and consent should be recovered by call or mail. */
  needsConsentRecovery: boolean;
  /** True when a call is possible only after a National DNCL check. */
  callNeedsDnclCheck: boolean;
}

export function decideOutreach(input: OutreachInput): OutreachDecision {
  if (input.doNotContact) {
    return { primary: 'none', allowed: [], needsConsentRecovery: false, callNeedsDnclCheck: false };
  }
  const allowed: OutreachChannel[] = [];
  if (input.hasEmail && input.email?.allowed) allowed.push('email');
  if (input.hasMobile && input.sms?.allowed) allowed.push('sms');
  const callExempt = input.hasPhone && input.call?.status === 'exempt';
  const callNeedsDnclCheck = input.hasPhone && input.call?.status === 'check_national_dncl';
  if (callExempt) allowed.push('call');
  if (input.hasMailingAddress) allowed.push('mail');

  const electronic = allowed.includes('email') || allowed.includes('sms');
  const primary: OutreachChannel = allowed.includes('call')
    ? 'call'
    : allowed.includes('sms')
      ? 'sms'
      : allowed.includes('email')
        ? 'email'
        : allowed.includes('mail')
          ? 'mail'
          : 'none';

  return { primary, allowed, needsConsentRecovery: !electronic, callNeedsDnclCheck };
}
