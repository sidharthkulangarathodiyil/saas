import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderListingAlert, alertDue } from '../src/email/listing-alert.js';

test('listing alert: subject, cap at 10, footer, escaping', () => {
  const homes = Array.from({ length: 12 }, (_, i) => ({ url: `https://k/l/${i}`, price: 900000 + i, address: `${i} Ann St <x>`, facts: '3 bd · semi', priceCut: i === 0 }));
  const e = renderListingAlert({ firstName: 'Omar', area: 'L5G', homes, moreUrl: 'https://k/s', agentName: 'Sidharth K.', brokerageName: 'B', mailingAddress: '1 Main St', unsubscribeUrl: 'https://k/u/t', prefsUrl: 'https://k/p/t' });
  assert.equal(e.subject, '12 new homes in L5G');
  assert.equal((e.html.match(/https:\/\/k\/l\//g) ?? []).length, 10);
  assert.ok(e.html.includes('See all 12') && e.html.includes('PRICE CUT') && !e.html.includes('<x>'));
  assert.ok(e.text.includes('1 Main St') && e.text.includes('https://k/u/t'));
});
test('alert frequency', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  assert.ok(alertDue('daily', null, now));
  assert.ok(!alertDue('daily', new Date('2026-12-07T00:00:00Z'), now));
  assert.ok(alertDue('daily', new Date('2026-12-06T10:00:00Z'), now));
  assert.ok(!alertDue('weekly', new Date('2026-12-03T00:00:00Z'), now));
  assert.ok(alertDue('instant', new Date(), now));
});
