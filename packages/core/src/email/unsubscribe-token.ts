/**
 * Signed unsubscribe tokens: contact + org + channel, HMAC-SHA256. No database lookup needed to verify,
 * and they keep working for 400 days (CASL needs at least 60 days after sending).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface UnsubPayload { c: string; o: string; ch: 'email' | 'sms'; iat: number }
export const UNSUB_TTL_DAYS = 400;

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export function signUnsubToken(p: Omit<UnsubPayload, 'iat'>, secret: string, now = Date.now()): string {
  const body = b64(JSON.stringify({ ...p, iat: Math.floor(now / 1000) }));
  const sig = b64(createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyUnsubToken(token: string, secret: string, now = Date.now()): UnsubPayload | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const want = createHmac('sha256', secret).update(body).digest();
  const got = Buffer.from(sig, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as UnsubPayload;
    if (now / 1000 - p.iat > UNSUB_TTL_DAYS * 86400) return null;
    return p;
  } catch { return null; }
}
