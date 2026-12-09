import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cemPermission, unsubscribeDeadline } from '../src/compliance/casl.js';
import { callPermission, withinCallingHours } from '../src/compliance/dncl.js';
import { decideOutreach } from '../src/compliance/outreach.js';

const asOf = '2026-12-04';

test('implied consent from a purchase lasts 24 months', () => {
  const ok = cemPermission([{ basis: 'implied_ebr_transaction', channel: 'all', date: '2025-06-30' }], [], 'email', asOf);
  assert.equal(ok.allowed, true);
  assert.equal(ok.expiresOn, '2027-06-30');
  const expired = cemPermission([{ basis: 'implied_ebr_transaction', channel: 'all', date: '2022-04-29' }], [], 'email', asOf);
  assert.equal(expired.allowed, false);
});

test('inquiry consent lasts 6 months; contract in effect has no expiry', () => {
  assert.equal(cemPermission([{ basis: 'implied_inquiry', channel: 'email', date: '2026-07-01' }], [], 'email', asOf).allowed, true);
  assert.equal(cemPermission([{ basis: 'implied_inquiry', channel: 'email', date: '2026-05-01' }], [], 'email', asOf).allowed, false);
  const c = cemPermission([{ basis: 'implied_ebr_contract', channel: 'all', date: '2027-12-31', contractInEffect: true }], [], 'sms', asOf);
  assert.equal(c.allowed, true);
  assert.equal(c.expiresOn, null);
});

test('express consent beats implied; channel scoping works', () => {
  const p = cemPermission(
    [
      { basis: 'implied_ebr_transaction', channel: 'all', date: '2026-01-10' },
      { basis: 'express', channel: 'email', date: '2026-02-01' },
    ], [], 'email', asOf);
  assert.equal(p.basis, 'express');
  assert.equal(cemPermission([{ basis: 'express', channel: 'email', date: '2026-02-01' }], [], 'sms', asOf).allowed, false);
});

test('withdrawal blocks implied consent; only later express consent re-enables', () => {
  const consents = [{ basis: 'implied_ebr_transaction' as const, channel: 'all' as const, date: '2026-01-10' }];
  const w = [{ channel: 'all' as const, date: '2026-03-01' }];
  assert.equal(cemPermission(consents, w, 'email', asOf).allowed, false);
  const again = cemPermission([...consents, { basis: 'express', channel: 'email', date: '2026-04-01' }], w, 'email', asOf);
  assert.equal(again.allowed, true);
});

test('personal relationship requires attestation and ranks below implied', () => {
  const p = cemPermission([{ basis: 'personal_relationship', channel: 'all', date: '2026-01-01' }], [], 'email', asOf);
  assert.equal(p.allowed, true);
  assert.equal(p.requiresAttestation, true);
});

test('unsubscribe deadline skips weekends (10 business days)', () => {
  assert.equal(unsubscribeDeadline('2026-12-04'), '2026-12-18'); // Fri -> Fri two weeks later
});

test('DNCL: 18-month EBR, 6-month inquiry, express, internal DNC', () => {
  assert.equal(callPermission({ asOf, lastTransactionDate: '2025-08-01' }).status, 'exempt');
  assert.equal(callPermission({ asOf, lastTransactionDate: '2025-05-01' }).status, 'check_national_dncl');
  assert.equal(callPermission({ asOf, lastInquiryDate: '2026-07-01' }).status, 'exempt');
  assert.equal(callPermission({ asOf, lastTransactionDate: '2015-01-01', expressCallConsentDate: '2026-01-01' }).status, 'exempt');
  assert.equal(callPermission({ asOf, expressCallConsentDate: '2026-01-01', onInternalDoNotCallList: true }).status, 'blocked');
});

test('calling hours', () => {
  assert.equal(withinCallingHours(2, 9 * 60), true);
  assert.equal(withinCallingHours(2, 21 * 60 + 30), false);
  assert.equal(withinCallingHours(6, 9 * 60 + 30), false);
  assert.equal(withinCallingHours(0, 17 * 60 + 59), true);
});

test('old past client with no consent: mail + consent recovery, call needs DNCL check', () => {
  const d = decideOutreach({
    email: cemPermission([{ basis: 'implied_ebr_transaction', channel: 'all', date: '2021-06-01' }], [], 'email', asOf),
    sms: null,
    call: callPermission({ asOf, lastTransactionDate: '2021-06-01' }),
    hasEmail: true, hasMobile: false, hasPhone: true, hasMailingAddress: true,
  });
  assert.equal(d.primary, 'mail');
  assert.deepEqual(d.allowed, ['mail']);
  assert.equal(d.needsConsentRecovery, true);
  assert.equal(d.callNeedsDnclCheck, true);
});
