/**
 * Sends one monthly update. The consent gate is the first thing that runs and
 * cannot be bypassed: no valid CASL basis -> no email/SMS, and the contact is
 * routed to consent recovery (agent call if exempt, or a mailed postcard).
 *
 * Skeleton: wire `db`, `mailer`, `sms` and `queue` to real implementations.
 */

import {
  cemPermission,
  decideOutreach,
  callPermission,
  type ConsentEvent,
  type WithdrawalEvent,
} from '@keyline/core';

export interface DigestSendDeps {
  db: {
    loadDigest(id: string): Promise<{ id: string; orgId: string; contactId: string; payload: unknown }>;
    loadConsents(contactId: string): Promise<{ consents: ConsentEvent[]; withdrawals: WithdrawalEvent[] }>;
    loadContactChannels(contactId: string): Promise<{
      email?: string; mobile?: string; phone?: string; hasMailingAddress: boolean;
      doNotContact: boolean; lastTransactionDate?: string; onInternalDnc: boolean; expressCallConsentDate?: string;
    }>;
    markDigest(id: string, status: 'sent' | 'skipped_no_consent', basis?: string): Promise<void>;
  };
  mailer: { sendMonthlyUpdate(to: string, digestId: string): Promise<string> };
  sms: { sendMonthlyUpdate(to: string, digestId: string): Promise<string> };
  queue: { enqueue(job: 'consent-recovery', data: { contactId: string; channel: 'call' | 'mail' }): Promise<void> };
  today(): string; // ISO date in the org's timezone
}

export async function digestSend(digestId: string, deps: DigestSendDeps): Promise<void> {
  const asOf = deps.today();
  const digest = await deps.db.loadDigest(digestId);
  const { consents, withdrawals } = await deps.db.loadConsents(digest.contactId);
  const c = await deps.db.loadContactChannels(digest.contactId);

  const email = cemPermission(consents, withdrawals, 'email', asOf);
  const sms = cemPermission(consents, withdrawals, 'sms', asOf);
  const call = callPermission({
    asOf,
    lastTransactionDate: c.lastTransactionDate ?? null,
    expressCallConsentDate: c.expressCallConsentDate ?? null,
    onInternalDoNotCallList: c.onInternalDnc,
  });
  const decision = decideOutreach({
    email, sms, call,
    hasEmail: !!c.email, hasMobile: !!c.mobile, hasPhone: !!c.phone,
    hasMailingAddress: c.hasMailingAddress, doNotContact: c.doNotContact,
  });

  if (decision.allowed.includes('email') && c.email) {
    await deps.mailer.sendMonthlyUpdate(c.email, digest.id);
    await deps.db.markDigest(digest.id, 'sent', email.basis ?? undefined);
    return;
  }
  if (decision.allowed.includes('sms') && c.mobile) {
    await deps.sms.sendMonthlyUpdate(c.mobile, digest.id);
    await deps.db.markDigest(digest.id, 'sent', sms.basis ?? undefined);
    return;
  }

  await deps.db.markDigest(digest.id, 'skipped_no_consent');
  if (decision.allowed.includes('call')) {
    await deps.queue.enqueue('consent-recovery', { contactId: digest.contactId, channel: 'call' });
  } else if (decision.allowed.includes('mail')) {
    await deps.queue.enqueue('consent-recovery', { contactId: digest.contactId, channel: 'mail' });
  }
}
