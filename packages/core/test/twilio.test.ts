import { test } from 'node:test';
import assert from 'node:assert/strict';
import { twilioSignature, verifyTwilioSignature } from '../src/messaging/twilio-signature.js';

// Expected value computed independently (Python hmac) with the algorithm from Twilio's security docs.
// Before launch, also check one real webhook from your Twilio account.
test('twilio signature: matches independent implementation, rejects tampering', () => {
  const url = 'https://app.keyline.ca/api/webhooks/sms';
  const params = { Body: 'STOP', From: '+19055550101', To: '+16475550000', MessageSid: 'SM123' };
  assert.equal(twilioSignature(url, params, 'tok'), 'zu5dyBohUZNT8NJK3dDitUf8yT0=');
  assert.ok(verifyTwilioSignature(url, params, 'zu5dyBohUZNT8NJK3dDitUf8yT0=', 'tok'));
  assert.ok(!verifyTwilioSignature(url, { ...params, Body: 'START' }, 'zu5dyBohUZNT8NJK3dDitUf8yT0=', 'tok'));
  assert.ok(!verifyTwilioSignature(url, params, null, 'tok'));
});
