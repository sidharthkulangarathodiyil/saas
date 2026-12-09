import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorFingerprint, scrub } from '../src/ops/fingerprint.js';

test('fingerprint groups same error with different ids; scrubs secrets', () => {
  const st = 'Error: x\n    at resolveHome (/app/src/jobs/resolve-homes.ts:40:12)\n    at node:internal/x';
  const a = errorFingerprint('worker', 'Error', 'contact 7f3a1b2c-1111-2222-3333-444455556666 not found (42)', st);
  const b = errorFingerprint('worker', 'Error', 'contact 0a0a0a0a-1111-2222-3333-444455556666 not found (7)', st);
  const c = errorFingerprint('worker', 'TypeError', 'contact x not found', st);
  assert.equal(a.fingerprint, b.fingerprint);
  assert.notEqual(a.fingerprint, c.fingerprint);
  assert.equal(a.where, 'resolveHome (/app/src/jobs/resolve-homes.ts');
  assert.equal(scrub('Bearer abc.def failed for sid@x.ca with token=xyz'), 'Bearer [redacted] failed for [email] with token=[redacted]');
  assert.ok(!scrub('Stripe: Invalid API Key provided: sk_live_123abc').includes('sk_live_123abc'));
});
