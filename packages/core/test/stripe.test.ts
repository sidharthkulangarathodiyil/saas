import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifyStripeSignature } from '../src/billing/stripe-signature.js';

test('stripe signature: valid, wrong secret, tampered, too old', () => {
  const body = '{"id":"evt_1"}', t = 1_800_000_000;
  const sig = createHmac('sha256', 'whsec_x').update(`${t}.${body}`).digest('hex');
  const h = `t=${t},v1=${sig}`;
  assert.ok(verifyStripeSignature(body, h, 'whsec_x', t + 10));
  assert.ok(!verifyStripeSignature(body, h, 'whsec_y', t + 10));
  assert.ok(!verifyStripeSignature(body + ' ', h, 'whsec_x', t + 10));
  assert.ok(!verifyStripeSignature(body, h, 'whsec_x', t + 600));
  assert.ok(!verifyStripeSignature(body, null, 'whsec_x', t));
});
