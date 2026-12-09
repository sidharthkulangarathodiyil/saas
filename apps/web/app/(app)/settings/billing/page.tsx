import { redirect } from 'next/navigation';

/** Billing lives under Me. */
export default function BillingRedirect() {
  redirect('/me/billing');
}
