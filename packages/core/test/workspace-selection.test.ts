import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { activeWorkspace } from '../src/accounts/workspace.ts';

const solo = { orgId: 'solo', role: 'agent' };
const team = { orgId: 'team', role: 'broker_of_record' };

test('a single eligible workspace needs no selection', () => {
  assert.equal(activeWorkspace([solo]), solo);
  assert.equal(activeWorkspace([]), null);
});

test('multiple memberships require an explicit selection rather than preferring brokerage authority', () => {
  assert.equal(activeWorkspace([team, solo]), null);
  assert.equal(activeWorkspace([team, solo], 'solo'), solo);
  assert.equal(activeWorkspace([team, solo], 'team'), team);
});

test('unknown and stale selections never silently switch tenants, even when only one membership remains', () => {
  assert.equal(activeWorkspace([solo, team], 'another-team'), null);
  assert.equal(activeWorkspace([solo], 'team'), null);
  assert.equal(activeWorkspace([], 'team'), null);
});
