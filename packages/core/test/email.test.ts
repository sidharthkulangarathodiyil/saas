import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signUnsubToken, verifyUnsubToken } from '../src/email/unsubscribe-token.js';
import { renderHomeReport } from '../src/email/home-report.js';

test('unsubscribe token: round trip, tamper and expiry', () => {
  const t = signUnsubToken({ c: 'c1', o: 'o1', ch: 'email' }, 'secret');
  assert.equal(verifyUnsubToken(t, 'secret')?.c, 'c1');
  assert.equal(verifyUnsubToken(t, 'other'), null);
  assert.equal(verifyUnsubToken(t.slice(0, -2) + 'xx', 'secret'), null);
  assert.equal(verifyUnsubToken(t, 'secret', Date.now() + 401 * 86400_000), null);
  assert.ok(verifyUnsubToken(t, 'secret', Date.now() + 61 * 86400_000));
});

test('home report: CASL footer, escaping, range and change', () => {
  const e = renderHomeReport({
    firstName: 'Priya', agentName: 'Sidharth K.', brokerageName: 'Test Realty Inc., Brokerage', mailingAddress: '1 Main St, Toronto ON',
    agentEmail: 's@x.ca', address: '214 Lakeshore Rd E <b>', value: { low: 1_400_000, mid: 1_480_000, high: 1_560_000, basis: 'Based on 6 similar homes sold nearby.' },
    changePct: 0.021, areaStory: 'A steady month.', portalUrl: 'https://keyline.ca/h/abc', unsubscribeUrl: 'https://keyline.ca/u/t', prefsUrl: 'https://keyline.ca/p', monthLabel: 'December',
  });
  assert.match(e.subject, /about \$1,480,000 \(up 2\.1%\)/);
  assert.match(e.html, /\$1,400,000 – \$1,560,000/);
  assert.ok(!e.html.includes('<b>') && e.html.includes('&lt;b&gt;'));
  for (const part of [e.html, e.text]) {
    assert.ok(part.includes('1 Main St, Toronto ON'));
    assert.ok(part.includes('https://keyline.ca/u/t'));
    assert.ok(part.includes('not an appraisal'));
  }
});

test('home report: dates the estimate and does not invent a range or change', () => {
  const input = {
    firstName: 'Priya', agentName: 'Alex Chen', brokerageName: 'Cedar & Co.', mailingAddress: '1 Main St',
    agentEmail: 'alex@example.com', address: '24 Cedarfield Lane', value: { low: 1_420_000, mid: 1_485_000, high: 1_550_000, basis: 'Uses 8 comparable home sales.' },
    changePct: .011, areaStory: null, portalUrl: 'https://example.com/home', unsubscribeUrl: 'https://example.com/u/t',
    prefsUrl: 'https://example.com/p/t', monthLabel: 'December', valuationDate: '2026-12-01',
  };
  const valued = renderHomeReport(input);
  assert.match(valued.html, /Estimate dated 2026-12-01/);
  assert.match(valued.text, /since the previous estimate/);
  const noEstimate = renderHomeReport({ ...input, value: null });
  for (const part of [noEstimate.html, noEstimate.text]) {
    assert.match(part, /reliable estimate is not available yet/);
    assert.doesNotMatch(part, /\$1,485,000|1\.1%/);
  }
});
