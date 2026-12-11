import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planToday, engagementSummary, isHeating, isQuiet } from '../src/today/plan.js';

test('today: ordered by urgency, legal action only, capped', () => {
  const r = planToday([
    { contactId: '1', name: 'Gwen L.', homeEvent: { type: 'listed', ageDays: 2, byOwnBrokerage: false }, canCall: true, canEmail: true },
    { contactId: '2', name: 'Marcus T.', renewalMonths: 4, canCall: false, canEmail: true },
    { contactId: '3', name: 'Priya Sharma', replyWaiting: true, canCall: true, canEmail: true },
    { contactId: '4', name: 'Nobody', canCall: true, canEmail: true },
    { contactId: '5', name: 'Arjun M.', renewalMonths: 3, canCall: false, canEmail: false },
    { contactId: '6', name: 'Sofia R.', reportOpens14d: 4, canCall: true, canEmail: true, doneToday: true },
  ]);
  assert.deepEqual(r.focus.map((f) => f.contactId), ['3', '1', '2']);
  assert.equal(r.focus[0]!.action, 'reply');
  assert.equal(r.focus[2]!.action, 'email');
  assert.match(r.focus[1]!.reason, /just listed with another brokerage/);
  assert.equal(planToday(Array.from({ length: 9 }, (_, i) => ({ contactId: String(i), name: `P${i}`, renewalMonths: 2, canCall: true, canEmail: true }))).moreWaiting, 3);
});

test('today: a due follow-up comes back, ranked below a fresh listing; done-today people drop off', () => {
  const r = planToday([
    { contactId: 'f', name: 'Priya S.', followUpDue: true, canCall: true, canEmail: false },
    { contactId: 'l', name: 'Gwen L.', homeEvent: { type: 'listed', ageDays: 1, byOwnBrokerage: false }, canCall: true, canEmail: true },
    { contactId: 'r', name: 'Omar K.', renewalMonths: 3, canCall: false, canEmail: true },
    { contactId: 'd', name: 'Done D.', followUpDue: true, doneToday: true, canCall: true, canEmail: true },
  ]);
  assert.deepEqual(r.focus.map((f) => f.contactId), ['l', 'f', 'r']);
  assert.equal(r.focus[1]!.reason, 'You planned to follow up with Priya today');
});

test('today: heating up from opens, clicks and portal visits, with a plain reason', () => {
  const r = planToday([
    { contactId: 'h', name: 'Priya Sharma', reportOpens14d: 1, portalVisits14d: 2, canCall: false, canEmail: true },
    { contactId: 'g', name: 'Glance Only', reportOpens14d: 2, canCall: true, canEmail: true },
  ]);
  assert.equal(r.focus.length, 1);
  assert.equal(r.focus[0]!.kind, 'heating');
  assert.equal(r.focus[0]!.action, 'email');
  assert.equal(r.focus[0]!.reason, 'Priya checked their home twice and opened your emails once in the last 2 weeks');
});

test('today: quiet only when we have been reaching out and heard nothing', () => {
  const base = { canCall: true, canEmail: true } as const;
  assert.equal(isQuiet({ contactId: 'a', name: 'A', ...base, emailsSent90d: 3, daysSinceEngaged: 120 }), true);
  assert.equal(isQuiet({ contactId: 'b', name: 'B', ...base, emailsSent90d: 3, daysSinceEngaged: null }), true);
  assert.equal(isQuiet({ contactId: 'c', name: 'C', ...base, emailsSent90d: 1, daysSinceEngaged: null }), false); // not enough sends to judge
  assert.equal(isQuiet({ contactId: 'd', name: 'D', ...base, emailsSent90d: 3, daysSinceEngaged: 20 }), false);
  const r = planToday([{ contactId: 'a', name: 'Omar Haddad', ...base, emailsSent90d: 3, daysSinceEngaged: 94 },
    { contactId: 'r', name: 'Renews Soon', ...base, renewalMonths: 3 }]);
  assert.deepEqual(r.focus.map((f) => f.kind), ['renewal', 'quiet']);
  assert.match(r.focus[1]!.reason, /quiet for 94 days/);
});

test('today: engagement summary counts the whole book', () => {
  const s = engagementSummary([
    { contactId: '1', name: 'A', canCall: false, canEmail: true, daysSinceEngaged: 3, clicks14d: 2 },
    { contactId: '2', name: 'B', canCall: true, canEmail: true, emailsSent90d: 2, daysSinceEngaged: null },
    { contactId: '3', name: 'C', canCall: true, canEmail: false, renewalMonths: 2 },
  ]);
  assert.deepEqual(s, { total: 3, enrolled: 2, engaged30d: 1, heating: 1, quiet: 1, renewalsSoon: 1 });
  assert.equal(isHeating({ contactId: 'x', name: 'X', canCall: true, canEmail: true, reportOpens14d: 3 }), true);
});
