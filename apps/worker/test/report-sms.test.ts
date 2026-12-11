import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendReportSms, smsReportConfig } from '../src/jobs/report-sms.js';

const ENV = {
  APP_BASE_URL: 'https://keyline.example/ignored?ref=never-in-text#ignored',
  TWILIO_ACCOUNT_SID: `AC${'1'.repeat(32)}`,
  TWILIO_MESSAGING_SERVICE_SID: `MG${'2'.repeat(32)}`,
  SMS_PROVIDER_API_KEY: 'synthetic-placeholder',
};
const CONFIG = smsReportConfig(ENV)!;
const NUMBER = '+14165550101';
const MESSAGE_SID = `SM${'3'.repeat(32)}`;

test('requires all Twilio values and an HTTPS app URL, without including URL credentials', () => {
  assert.equal(CONFIG.portalUrl, 'https://keyline.example/home');
  for (const env of [
    { ...ENV, APP_BASE_URL: 'http://keyline.example' },
    { ...ENV, APP_BASE_URL: 'https://user:password@keyline.example' },
    { ...ENV, APP_BASE_URL: 'not a URL' },
    { ...ENV, TWILIO_ACCOUNT_SID: '../other' },
    { ...ENV, TWILIO_MESSAGING_SERVICE_SID: '' },
    { ...ENV, SMS_PROVIDER_API_KEY: '' },
  ]) assert.equal(smsReportConfig(env), null);
});

test('makes one bounded, non-redirecting provider request with a sign-in link, no report data, and STOP', async () => {
  let calls = 0;
  const transport: typeof fetch = async (input, init) => {
    calls++;
    assert.equal(input, `https://api.twilio.com/2010-04-01/Accounts/${ENV.TWILIO_ACCOUNT_SID}/Messages.json`);
    assert.equal(init?.method, 'POST');
    assert.equal(init?.redirect, 'error');
    assert.ok(init?.signal instanceof AbortSignal);
    assert.equal(init.signal.aborted, false);
    assert.ok(init.body instanceof URLSearchParams);
    assert.deepEqual(Object.fromEntries(init.body), {
      To: NUMBER,
      MessagingServiceSid: ENV.TWILIO_MESSAGING_SERVICE_SID,
      Body: 'Keyline: Your home report is ready. Sign in: https://keyline.example/home Reply STOP to opt out.',
    });
    assert.equal(new Headers(init.headers).get('Authorization'),
      `Basic ${Buffer.from(`${ENV.TWILIO_ACCOUNT_SID}:${ENV.SMS_PROVIDER_API_KEY}`).toString('base64')}`);
    return Response.json({ sid: MESSAGE_SID, status: 'accepted' }, { status: 201 });
  };
  assert.deepEqual(await sendReportSms(CONFIG, NUMBER, transport), { status: 'accepted', providerMessageId: MESSAGE_SID });
  assert.equal(calls, 1);
});

test('rejects invalid mobile numbers without contacting the provider', async () => {
  let calls = 0;
  const transport: typeof fetch = async () => { calls++; throw new Error('unexpected request'); };
  assert.deepEqual(await sendReportSms(CONFIG, '416-555-0101', transport), { status: 'rejected', reason: 'invalid_recipient' });
  assert.equal(calls, 0);
});

test('only retries confirmed provider throttling; does not expose raw errors or retry ambiguous responses', async () => {
  const attempt = (status: number, headers: HeadersInit = {}) =>
    sendReportSms(CONFIG, NUMBER, async () => new Response(`details for ${NUMBER}`, { status, headers }));
  assert.deepEqual(await attempt(429, { 'Retry-After': '40' }), { status: 'retryable', reason: 'rate_limited', retryAfterSeconds: 40 });
  assert.deepEqual(await attempt(429, { 'Retry-After': 'not a duration' }), { status: 'retryable', reason: 'rate_limited' });
  assert.deepEqual(await attempt(400), { status: 'rejected', reason: 'provider_rejected' });
  assert.deepEqual(await attempt(408), { status: 'unknown', reason: 'ambiguous_provider_response' });
  assert.deepEqual(await attempt(503), { status: 'unknown', reason: 'ambiguous_provider_response' });
  assert.deepEqual(await sendReportSms(CONFIG, NUMBER, async () => { throw new Error(`timeout: ${NUMBER}`); }),
    { status: 'unknown', reason: 'network_or_timeout' });
  assert.deepEqual(await attempt(201), { status: 'unknown', reason: 'invalid_provider_receipt' });
  assert.deepEqual(await sendReportSms(CONFIG, NUMBER, async () => Response.json({ sid: MESSAGE_SID, status: 'failed' }, { status: 201 })),
    { status: 'rejected', reason: 'provider_rejected' });
});
