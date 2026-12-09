import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planToday } from '../src/today/plan.js';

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
