import assert from 'node:assert/strict';
import test from 'node:test';
import { activityScopeKey, decodeActivityCursor, makeActivityPage, PAGE_SIZE, type ActivityRow } from '../lib/activity-page';

const scope = activityScopeKey({ orgId: 'org', userId: 'agent', role: 'agent' });
const at = '2026-12-09T12:00:00.000Z';
function row(n: bigint, head: bigint, type = 'email_open'): ActivityRow {
  return { id: `e${n}`, contact_id: 'client', name: null, type, at, seq: n.toString(), head: head.toString() };
}

test('cursor is exact above JS safe integers, scoped and range-checked', () => {
  assert.equal(decodeActivityCursor(`${scope}.9007199254740999`, scope), '9007199254740999');
  assert.equal(decodeActivityCursor(`${scope}.9223372036854775807`, scope), '9223372036854775807');
  for (const invalid of ['', 'foo.9', `${scope}.-9`, `${scope}.0009`, `${scope}.9223372036854775808`, `${scope}.2.1`]) {
    assert.equal(decodeActivityCursor(invalid, scope), null);
  }
  assert.notEqual(scope, activityScopeKey({ orgId: 'another', userId: 'agent', role: 'agent' }));
  assert.notEqual(scope, activityScopeKey({ orgId: 'org', userId: 'agent', role: 'office_manager', officeId: 'office' }));
});

test('burst with the same occurrence time advances by the last consumed sequence, never wall time', () => {
  const start = 9007199254740991n;
  const head = start + 100n;
  const rows = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => row(start + BigInt(i + 1), head));
  const one = makeActivityPage(rows, scope, start.toString());
  assert.equal(one.items.length, 30);
  assert.equal(one.cursor, `${scope}.${start + 30n}`);
  assert.equal(one.hasMore, true);

  const remaining = rows.slice(-1);
  const two = makeActivityPage(remaining, scope, (start + 30n).toString());
  assert.equal(two.items.length, 1);
  assert.equal(two.items[0]!.id, rows[30]!.id);
  assert.equal(two.cursor, `${scope}.${head}`);
  assert.equal(two.hasMore, false);
});

test('history mounts silently and empty snapshots still advance past out-of-scope receipt sequences', () => {
  const history = makeActivityPage([row(1n, 6n, 'portal_signup')], scope, null);
  assert.equal(history.reset, true);
  assert.equal(history.cursor, `${scope}.6`);
  assert.equal(history.items[0]!.text, 'requested access to their homeowner portal');
  const empty = makeActivityPage([{ id: null, contact_id: null, name: null, type: null, at: null, seq: null, head: '19' }], scope, '6');
  assert.deepEqual(empty, { items: [], cursor: `${scope}.19`, reset: false, hasMore: false });
});

test('event labels do not treat tracked email opens or old browsing as proof of intent', () => {
  const page = makeActivityPage([row(1n, 2n), row(2n, 2n, 'portal_view')], scope, '0');
  assert.equal(page.items[0]!.text, 'had an email open recorded');
  assert.equal(page.items[1]!.text, 'visited their homeowner portal');
});
