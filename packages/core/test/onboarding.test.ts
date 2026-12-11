import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onboardingPath } from '../src/accounts/onboarding.ts';

test('realtor alone gets a private workspace even if colleagues use Keyline solo', () => {
  assert.equal(onboardingPath('realtor', false, 'own'), 'solo_workspace');
  assert.equal(onboardingPath('realtor', false, 'join'), 'solo_workspace');
});
test('realtor may join an existing team or stay on their own', () => {
  assert.equal(onboardingPath('realtor', true, 'join'), 'join_request');
  assert.equal(onboardingPath('realtor', true, 'own'), 'solo_workspace');
});
test('a brokerage never gets two team workspaces', () => {
  assert.equal(onboardingPath('broker', false, 'own'), 'team_workspace');
  assert.equal(onboardingPath('broker', true, 'own'), 'join_request');
});
