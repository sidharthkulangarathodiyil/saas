/** Minimal Stripe REST client (no SDK): form-encoded POSTs, idempotency keys. */
import { trackApi } from '@keyline/db';
type Params = Record<string, string | number | boolean | undefined>;

export async function stripe<T>(path: string, params: Params = {}, idempotencyKey?: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.append(k, String(v));
  const res = await trackApi('stripe', path.split('/')[0]!, 1, () => fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST', body, signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
  }).then((r) => { if (r.status >= 500) throw new Error(`Stripe HTTP ${r.status}`); return r; }));
  const json = (await res.json()) as T & { error?: { message: string } };
  if (!res.ok) throw new Error(`Stripe: ${json.error?.message ?? res.status}`);
  return json;
}

/** Price IDs come from your Stripe dashboard (CAD, monthly). */
export const PRICES = {
  solo: process.env.STRIPE_PRICE_SOLO, pro: process.env.STRIPE_PRICE_PRO, team: process.env.STRIPE_PRICE_TEAM_SEAT,
} as const;
export const HOME_LIMITS: Record<string, number> = { free: 25, solo: 300, pro: 1000, team: 1000, brokerage: 1000 };
