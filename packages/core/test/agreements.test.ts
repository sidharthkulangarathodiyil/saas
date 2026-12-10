import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepsDone, isLive, daysToExpiry, canMove } from '../src/agreements/steps.ts';

test('steps done follow the lifecycle', () => {
  assert.equal(stepsDone('not_started'), 0);
  assert.equal(stepsDone('waiting_broker'), 2);
  assert.equal(stepsDone('waiting_proptx'), 3);
  assert.equal(stepsDone('approved'), 4);
  assert.equal(stepsDone('declined', 'waiting_proptx'), 3);
});
test('live only when approved and not expired', () => {
  assert.equal(isLive({ status: 'approved', expiresAt: '2027-01-01' }, '2026-12-09'), true);
  assert.equal(isLive({ status: 'approved', expiresAt: '2026-12-08' }, '2026-12-09'), false);
  assert.equal(isLive({ status: 'waiting_broker' }, '2026-12-09'), false);
});
test('days to expiry', () => { assert.equal(daysToExpiry('2026-12-19', '2026-12-09'), 10); assert.equal(daysToExpiry(null, '2026-12-09'), null); });
test('agents and brokers cannot approve; only a working key or staff can', () => {
  assert.equal(canMove('not_started', 'member_signed', 'agent'), true);
  assert.equal(canMove('waiting_broker', 'approved', 'agent'), false);
  assert.equal(canMove('waiting_broker', 'approved', 'broker'), false);
  assert.equal(canMove('waiting_broker', 'waiting_proptx', 'broker'), true);
  assert.equal(canMove('waiting_broker', 'approved', 'system'), true);
});
