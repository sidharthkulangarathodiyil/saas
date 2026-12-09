/**
 * Twilio webhook signature (X-Twilio-Signature): base64 HMAC-SHA1 over the full URL followed by
 * each POST parameter name+value, sorted by name, using the account's auth token.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export function twilioSignature(url: string, params: Record<string, string>, authToken: string): string {
  const data = Object.keys(params).sort().reduce((s, k) => s + k + params[k], url);
  return createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');
}

export function verifyTwilioSignature(url: string, params: Record<string, string>, header: string | null, authToken: string): boolean {
  if (!header) return false;
  const want = Buffer.from(twilioSignature(url, params, authToken)), got = Buffer.from(header);
  return want.length === got.length && timingSafeEqual(want, got);
}
