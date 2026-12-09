'use server';
import { redirect } from 'next/navigation';
import { can, PLANS } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { stripe, PRICES } from '@/lib/stripe';

export async function startCheckout(form: FormData) {
  const a = await requireActor();
  if (!can(a, 'billing.manage')) redirect('/me');
  const plan = String(form.get('plan')) as keyof typeof PRICES;
  const price = PRICES[plan];
  if (!price) throw new Error(`No Stripe price configured for ${plan}`);
  const seats = plan === 'team' ? Math.max(PLANS.team.minSeats, Number(form.get('seats') ?? PLANS.team.minSeats)) : 1;
  const sub = await withOrg(a.orgId, async (tx) => (await tx.query<{ stripe_customer_id: string | null }>('select stripe_customer_id from subscriptions where org_id = $1', [a.orgId])).rows[0]);
  const base = process.env.APP_BASE_URL!;
  const s = await stripe<{ url: string }>('checkout/sessions', {
    mode: 'subscription', client_reference_id: a.orgId,
    ...(sub?.stripe_customer_id ? { customer: sub.stripe_customer_id, 'customer_update[address]': 'auto' } : {}),
    'line_items[0][price]': price, 'line_items[0][quantity]': seats,
    'automatic_tax[enabled]': true,                         // GST/HST/PST/QST by the customer's address (Stripe Tax)
    'tax_id_collection[enabled]': true, billing_address_collection: 'required', currency: 'cad',
    'subscription_data[metadata][org_id]': a.orgId, 'subscription_data[metadata][plan]': plan,
    success_url: `${base}/me/billing?done=1`, cancel_url: `${base}/me/billing`, allow_promotion_codes: true,
  }, `checkout:${a.orgId}:${plan}:${seats}:${new Date().toISOString().slice(0, 13)}`);
  redirect(s.url);
}

export async function openPortal() {
  const a = await requireActor();
  if (!can(a, 'billing.manage')) redirect('/me');
  const sub = await withOrg(a.orgId, async (tx) => (await tx.query<{ stripe_customer_id: string | null }>('select stripe_customer_id from subscriptions where org_id = $1', [a.orgId])).rows[0]);
  if (!sub?.stripe_customer_id) redirect('/me/billing');
  // Stripe's customer portal: update card, invoices, cancel or pause (configure options in the Stripe dashboard).
  const p = await stripe<{ url: string }>('billing_portal/sessions', { customer: sub.stripe_customer_id, return_url: `${process.env.APP_BASE_URL}/me/billing` });
  redirect(p.url);
}
