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

test('home report: rich sections appear only with data, brand colour and photo are validated', () => {
  const base = { firstName: 'Priya', agentName: 'Sid', brokerageName: 'B', mailingAddress: '1 Main St', agentEmail: 's@x.ca', address: '42 Elmwood Ave N',
    value: { low: 1_479_000, mid: 1_565_500, high: 1_651_000, basis: 'Based on 6 sales.' }, changePct: null, areaStory: null,
    portalUrl: 'https://k/h', unsubscribeUrl: 'https://k/u', prefsUrl: 'https://k/p', monthLabel: 'December' };
  const plain = renderHomeReport(base);
  assert.ok(!plain.html.includes('Sold near you') && !plain.html.includes('Since you bought'));
  const rich = renderHomeReport({ ...base, brandColor: '#123abc', agentPhotoUrl: 'https://cdn.example/p.jpg', purchase: { price: 1_120_000, year: 2018 }, equityMid: 970_000,
    nearbySold: [{ address: '38 Elmwood Ave N', price: 1_612_000, date: '2026-11-20' }], insights: ['Up about $446K since you bought.'], keyDate: 'Happy home anniversary!' });
  assert.match(rich.html, /background:#123abc/);
  assert.match(rich.html, /\+\$446K/);
  assert.match(rich.html, /Sold near you[\s\S]*\$1,612,000/);
  assert.match(rich.text, /up about \$446K since you bought in 2018/);
  const bad = renderHomeReport({ ...base, brandColor: 'red;x:expression(1)', agentPhotoUrl: 'javascript:alert(1)' });
  assert.ok(!bad.html.includes('expression') && !bad.html.includes('javascript:'));
});
