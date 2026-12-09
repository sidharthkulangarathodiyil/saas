/**
 * Stripe webhooks → subscriptions. Verified signature, each event processed once (stripe_events).
 * Events: checkout.session.completed, customer.subscription.created|updated|deleted, invoice.payment_failed|paid.
 */
import { verifyStripeSignature } from '@keyline/core';
import { getPool, withOrg } from '@keyline/db';
import { HOME_LIMITS } from '@/lib/stripe';

interface Sub { id: string; customer: string; status: string; cancel_at_period_end: boolean; current_period_end?: number;
  items: { data: { price: { id: string }; quantity: number; current_period_end?: number }[] }; metadata: { org_id?: string; plan?: string } }

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripeSignature(raw, req.headers.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET ?? '')) return new Response('bad signature', { status: 400 });
  const ev = JSON.parse(raw) as { id: string; type: string; data: { object: Record<string, unknown> } };
  const first = await getPool().query('insert into stripe_events (id, type) values ($1,$2) on conflict do nothing returning id', [ev.id, ev.type]);
  if (!first.rowCount) return new Response('duplicate');

  const o = ev.data.object;
  if (ev.type === 'checkout.session.completed') {
    const orgId = o.client_reference_id as string | undefined;
    if (orgId) await withOrg(orgId, (tx) => tx.query(
      `insert into subscriptions (org_id, stripe_customer_id, stripe_subscription_id, plan, status, home_limit)
       values ($1,$2,$3,'free','incomplete',$4) on conflict (org_id) do update set stripe_customer_id = excluded.stripe_customer_id,
       stripe_subscription_id = excluded.stripe_subscription_id, updated_at = now()`,
      [orgId, o.customer, o.subscription, HOME_LIMITS.free]));
  } else if (ev.type.startsWith('customer.subscription.')) {
    const s = o as unknown as Sub;
    const orgId = s.metadata.org_id;
    if (orgId) {
      const plan = ev.type === 'customer.subscription.deleted' ? 'free' : (s.metadata.plan ?? 'solo');
      const item = s.items.data[0];
      const end = s.current_period_end ?? item?.current_period_end;
      await withOrg(orgId, async (tx) => {
        await tx.query(
          `insert into subscriptions (org_id, stripe_customer_id, stripe_subscription_id, plan, status, home_limit, seats, current_period_end, cancel_at_period_end, stripe_price_id)
           values ($1,$2,$3,$4,$5,$6,$7,to_timestamp($8),$9,$10)
           on conflict (org_id) do update set stripe_customer_id = excluded.stripe_customer_id, stripe_subscription_id = excluded.stripe_subscription_id,
             plan = excluded.plan, status = excluded.status, home_limit = excluded.home_limit, seats = excluded.seats,
             current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end,
             stripe_price_id = excluded.stripe_price_id, updated_at = now()`,
          [orgId, s.customer, s.id, plan, s.status, HOME_LIMITS[plan] ?? 25, item?.quantity ?? 1, end ?? null, s.cancel_at_period_end, item?.price.id ?? null]);
        await tx.query('update organizations set plan = $2 where id = $1', [orgId, plan]);
      });
    }
  } else if (ev.type === 'invoice.payment_failed' || ev.type === 'invoice.paid') {
    const customer = o.customer as string;
    const org = (await getPool().query<{ org_id: string }>('select org_id from subscription_by_customer($1)', [customer])).rows[0];
    if (org) await withOrg(org.org_id, (tx) => tx.query(
      ev.type === 'invoice.paid' ? 'update subscriptions set payment_failed_at = null where org_id = $1'
        : 'update subscriptions set payment_failed_at = coalesce(payment_failed_at, now()) where org_id = $1', [org.org_id]));
  }
  return new Response('ok');
}
