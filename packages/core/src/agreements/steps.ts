/**
 * PropTx data agreement lifecycle, shared by the agent guide, the broker console and the superadmin.
 * Keyline never approves an agreement: PropTx and the broker of record do. Keyline only moves the
 * status when it sees proof (a person's confirmation, or an access key that actually works).
 */
export type AgreementFeed = 'dla' | 'vow' | 'idx';
export type AgreementStatus = 'not_started' | 'member_signed' | 'vendor_signed' | 'waiting_broker' | 'waiting_proptx' | 'approved' | 'declined' | 'expired' | 'paused';

export const FEEDS: Record<AgreementFeed, { name: string; what: string; unlocks: string }> = {
  dla: { name: 'Data Licence (DLA)', what: 'Use board data inside Keyline', unlocks: 'Today, home matching, alerts and home values' },
  vow: { name: 'Virtual Office Website (VOW)', what: 'Show sold prices to approved homeowners', unlocks: 'Recently sold and comparables in the homeowner portal' },
  idx: { name: 'Internet Data Exchange (IDX)', what: 'Show active listings publicly', unlocks: 'Listings on your public Keyline page (optional)' },
};

export const STEPS = [
  { key: 'member_signed', label: 'Agent signs in PropTx', who: 'Agent' },
  { key: 'vendor_signed', label: 'Keyline confirms vendor', who: 'Keyline' },
  { key: 'waiting_broker', label: 'Broker of record approves', who: 'Broker' },
  { key: 'approved', label: 'PropTx approves, key arrives', who: 'PropTx' },
] as const;

/** How many of the 4 steps are done. Declined/expired/paused keep the furthest step reached. */
const DONE: Partial<Record<AgreementStatus, number>> = { not_started: 0, member_signed: 1, vendor_signed: 2, waiting_broker: 2, waiting_proptx: 3, approved: 4 };
export function stepsDone(status: AgreementStatus, reached: AgreementStatus = status): number {
  return DONE[status] ?? DONE[reached] ?? 0;
}

export function isLive(a: { status: AgreementStatus; expiresAt?: string | null }, today: string): boolean {
  return a.status === 'approved' && (!a.expiresAt || a.expiresAt >= today);
}

/** Days until expiry, or null. Used for "renew in 30 days" warnings. */
export function daysToExpiry(expiresAt: string | null | undefined, today: string): number | null {
  if (!expiresAt) return null;
  return Math.round((Date.parse(expiresAt) - Date.parse(today)) / 864e5);
}

/** Allowed manual moves. Approval needs a working key (verified) unless staff overrides with a reason. */
export function canMove(from: AgreementStatus, to: AgreementStatus, actor: 'agent' | 'broker' | 'staff' | 'system'): boolean {
  if (actor === 'agent') return from === 'not_started' && to === 'member_signed';
  if (actor === 'broker') return from === 'waiting_broker' && to === 'waiting_proptx';
  if (actor === 'system') return to === 'approved' || to === 'expired';
  return true; // staff: any move, always audited
}
