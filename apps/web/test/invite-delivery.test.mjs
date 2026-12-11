import assert from 'node:assert/strict';
import test from 'node:test';
import { deliverInviteEmails, inviteEmailConfig } from '../lib/invite-delivery.ts';
import { inviteEmailCandidates, InviteEmailInput } from '../lib/team-invite-input.ts';

const options = { token: 'fake-provider-token', from: 'Keyline <hello@example.test>', inviter: 'Sam', team: 'Example & Co.', role: 'an agent' };
const recipients = ['a', 'b', 'c'].map((id) => ({ id, email: `${id}@example.test`, url: `https://example.test/invite/token-${id}` }));
const messageId = 'b7bc2f4a-e38e-4336-af7d-e6c392c2f817';

test('missing or test-only configuration never dispatches invites', async () => {
  assert.equal(inviteEmailConfig({ APP_BASE_URL: 'https://example.test' }), null);
  assert.equal(inviteEmailConfig({ EMAIL_PROVIDER_API_KEY: 'POSTMARK_API_TEST', APP_BASE_URL: 'https://example.test' }), null);
  assert.equal(inviteEmailConfig({ EMAIL_PROVIDER_API_KEY: 'test', APP_BASE_URL: 'javascript:alert(1)' }), null);
  assert.equal(inviteEmailConfig({ EMAIL_PROVIDER_API_KEY: ' real ', APP_BASE_URL: 'https://example.test' })?.token, 'real');
  let calls = 0;
  const mock = async () => { calls++; return new Response(''); };
  assert.deepEqual(await deliverInviteEmails(recipients, { ...options, token: '' }, mock), recipients.map(() => ({ status: 'failed' })));
  assert.equal(calls, 0);
});

test('extracts distinct addresses from CSV and displays invalid email-shaped input', () => {
  const addresses = inviteEmailCandidates('"SAM@EXAMPLE.COM", Sam <sam@example.com>\n bad@\n mei@example.ca');
  assert.deepEqual(addresses, ['sam@example.com', 'bad@', 'mei@example.ca']);
  assert.deepEqual(addresses.map((address) => InviteEmailInput.safeParse(address).success), [true, false, true]);
  assert.deepEqual(inviteEmailCandidates("Terry O'Connor <terry.o'connor@example.org>"), ["terry.o'connor@example.org"]);
});

test('a mixed provider batch preserves accepted, rejected, and uncertain recipients', async () => {
  let calls = 0;
  const result = await deliverInviteEmails(recipients, options, async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.postmarkapp.com/email/batch');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    const request = JSON.parse(init.body);
    assert.deepEqual(request.map((r) => r.To), recipients.map((r) => r.email));
    assert.deepEqual(request.map((r) => r.Metadata.invite_id), recipients.map((r) => r.id));
    assert.ok(request.every((r) => r.MessageStream === 'outbound' && r.HtmlBody.includes('Example &amp; Co.')));
    return Response.json([
      { To: 'A@EXAMPLE.TEST', ErrorCode: 0, MessageID: messageId },
      { ErrorCode: 406 }, // Postmark does not include To in some per-message failure results.
      { To: 'c@example.test', ErrorCode: 101 },
    ]);
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, [{ status: 'sent', messageId }, { status: 'failed' }, { status: 'unknown' }]);
});

test('non-authoritative responses never guess the send outcome or retry transport', async () => {
  for (const scenario of [
    async () => { throw new DOMException('deadline elapsed', 'TimeoutError'); },
    async () => new Response(null, { status: 503 }),
    async () => new Response(null, { status: 408 }),
    async () => Response.json([{ To: 'a@example.test', ErrorCode: 0, MessageID: messageId }]),
    async () => new Response('not JSON'),
  ]) {
    let calls = 0;
    const result = await deliverInviteEmails(recipients, options, async () => { calls++; return scenario(); });
    assert.equal(calls, 1);
    assert.deepEqual(result, recipients.map(() => ({ status: 'unknown' })));
  }
});

test('malformed or misaddressed acknowledgements cannot count as sent', async () => {
  const result = await deliverInviteEmails(recipients, options, async () => Response.json([
    { To: 'b@example.test', ErrorCode: 0, MessageID: messageId },
    { To: 'b@example.test', ErrorCode: 0, MessageID: 'invalid' },
    { ErrorCode: 0, MessageID: messageId },
  ]));
  assert.deepEqual(result, recipients.map(() => ({ status: 'unknown' })));
});

test('explicit whole-request provider rejection is retryable', async () => {
  for (const status of [401, 422, 429]) {
    const result = await deliverInviteEmails(recipients, options, async () => new Response(null, { status }));
    assert.deepEqual(result, recipients.map(() => ({ status: 'failed' })));
  }
});
