import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAccessContact, contactBookScope, type Actor } from '../src/accounts/roles.js';
import { isValidBirthday } from '../src/dates.js';

const agent: Actor = { userId: 'agent', orgId: 'company', officeId: 'north', role: 'agent' };
const client = { orgId: 'company', ownerUserId: 'agent', officeId: 'north' };
const peerClient = { ...client, ownerUserId: 'other-agent' };
const unassignedClient = { orgId: 'company' };

test('agent and team lead can read and edit only their own assigned contacts', () => {
  for (const role of ['agent', 'team_lead'] as const) {
    const member = { ...agent, role };
    assert.equal(canAccessContact(member, 'people.read', client), true);
    assert.equal(canAccessContact(member, 'people.write', client), true);
    assert.equal(canAccessContact(member, 'message.send', client), true);
    assert.equal(canAccessContact(member, 'people.read', peerClient), false);
    assert.equal(canAccessContact(member, 'people.write', peerClient), false);
    assert.equal(canAccessContact(member, 'people.read', unassignedClient), false);
    assert.equal(canAccessContact(member, 'people.write', unassignedClient), false);
  }
});

test('assistant and viewer scope comes from an explicit delegated book', () => {
  const assistant: Actor = { ...agent, userId: 'assistant', role: 'assistant', worksForUserId: 'agent' };
  const viewer: Actor = { ...assistant, userId: 'viewer', role: 'viewer' };
  assert.deepEqual(contactBookScope(assistant), { kind: 'book', ownerUserId: 'agent' });
  assert.equal(canAccessContact(assistant, 'people.write', client), true);
  assert.equal(canAccessContact(assistant, 'message.send', client), true);
  assert.equal(canAccessContact(assistant, 'people.read', peerClient), false);
  assert.equal(canAccessContact({ ...assistant, worksForUserId: undefined }, 'people.read', client), false);
  assert.equal(canAccessContact(viewer, 'people.read', client), true);
  assert.equal(canAccessContact(viewer, 'people.write', client), false);
  assert.equal(canAccessContact(viewer, 'people.read', peerClient), false);
  assert.equal(canAccessContact({ ...viewer, worksForUserId: undefined }, 'people.read', client), false);
});

test('broker can read the organization; office manager needs a matching known office; neither can edit', () => {
  const broker: Actor = { ...agent, userId: 'broker', role: 'broker_of_record' };
  const manager: Actor = { ...agent, userId: 'manager', role: 'office_manager' };
  assert.equal(canAccessContact(broker, 'people.read', unassignedClient), true);
  assert.equal(canAccessContact(broker, 'people.write', client), false);
  assert.equal(canAccessContact(manager, 'people.read', peerClient), true);
  assert.equal(canAccessContact(manager, 'people.read', { ...client, officeId: 'south' }), false);
  assert.equal(canAccessContact(manager, 'people.read', unassignedClient), false);
  assert.equal(canAccessContact({ ...manager, officeId: undefined }, 'people.read', client), false);
  assert.equal(canAccessContact(manager, 'people.write', client), false);
  assert.equal(canAccessContact({ ...agent, role: 'homeowner' }, 'people.read', client), false);
  for (const staff of [agent, broker, manager]) {
    assert.equal(canAccessContact(staff, 'people.read', { ...client, orgId: 'other-company' }), false);
  }
});

test('birthday validation keeps leap days and clearing but rejects impossible or future dates', () => {
  const today = '2026-12-11';
  assert.ok(isValidBirthday(null, today));
  assert.ok(isValidBirthday('2000-02-29', today));
  assert.ok(isValidBirthday(today, today));
  for (const invalid of ['1900-02-29', '2020-02-30', '2020-04-31', '2020-13-01', '1999-00-01', '0000-01-01', '2026-12-12', '', undefined]) {
    assert.equal(isValidBirthday(invalid, today), false);
  }
});
