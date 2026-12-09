/**
 * Simple per-IP limiter for public, unauthenticated endpoints (unsubscribe, QR, Inbox Pass, invites).
 * In-memory: right for a single VPS. When running several web containers, move this to Redis.
 */
import { headers } from 'next/headers';

const buckets = new Map<string, { n: number; reset: number }>();

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'unknown').trim();
}

/** true = allowed. `limit` requests per `windowSec` per IP per key. */
export async function rateLimit(key: string, limit = 30, windowSec = 60): Promise<boolean> {
  const ip = await clientIp();
  const id = `${key}:${ip}`, now = Date.now();
  const b = buckets.get(id);
  if (!b || b.reset < now) { buckets.set(id, { n: 1, reset: now + windowSec * 1000 }); return true; }
  b.n++;
  if (buckets.size > 50_000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k); // keep memory bounded
  return b.n <= limit;
}

export const tooMany = () => new Response('Too many requests. Please wait a minute and try again.', { status: 429, headers: { 'retry-after': '60' } });
