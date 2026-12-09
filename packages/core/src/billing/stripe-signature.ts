/**
 * Stripe webhook signature check (Stripe-Signature: t=...,v1=...). Same algorithm as Stripe's SDK:
 * HMAC-SHA256 of `${t}.${rawBody}` with the endpoint secret; reject if older than 5 minutes.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]).filter((p) => p.length === 2));
  const t = Number(parts.t);
  if (!t || Math.abs(nowSec - t) > toleranceSec) return false;
  const want = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest();
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => Buffer.from(p.slice(3), 'hex'));
  return sigs.some((s) => s.length === want.length && timingSafeEqual(s, want));
}
