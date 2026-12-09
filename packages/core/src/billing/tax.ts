/**
 * Canadian sales tax on a Keyline subscription, by the customer's province.
 * Rates as of Dec 2026. PST/QST/RST on software services varies; confirm registration duties
 * with an accountant before charging them (Stripe Tax can also calculate this).
 */
export type Province = 'AB' | 'BC' | 'MB' | 'NB' | 'NL' | 'NS' | 'NT' | 'NU' | 'ON' | 'PE' | 'QC' | 'SK' | 'YT';

export interface TaxLine { label: string; rate: number }

export const SALES_TAX: Record<Province, TaxLine[]> = {
  AB: [{ label: 'GST', rate: 0.05 }],
  NT: [{ label: 'GST', rate: 0.05 }],
  NU: [{ label: 'GST', rate: 0.05 }],
  YT: [{ label: 'GST', rate: 0.05 }],
  BC: [{ label: 'GST', rate: 0.05 }, { label: 'PST', rate: 0.07 }],
  MB: [{ label: 'GST', rate: 0.05 }, { label: 'RST', rate: 0.07 }],
  SK: [{ label: 'GST', rate: 0.05 }, { label: 'PST', rate: 0.06 }],
  QC: [{ label: 'GST', rate: 0.05 }, { label: 'QST', rate: 0.09975 }],
  ON: [{ label: 'HST', rate: 0.13 }],
  NS: [{ label: 'HST', rate: 0.14 }],
  NB: [{ label: 'HST', rate: 0.15 }],
  NL: [{ label: 'HST', rate: 0.15 }],
  PE: [{ label: 'HST', rate: 0.15 }],
};

/** All money in cents. Each tax line is rounded separately, as it appears on the receipt. */
export function priceWithTax(subtotalCents: number, province: Province) {
  const lines = SALES_TAX[province].map((t) => ({ ...t, cents: Math.round(subtotalCents * t.rate) }));
  return { subtotalCents, lines, totalCents: subtotalCents + lines.reduce((s, l) => s + l.cents, 0) };
}

/** Failed payment: retry on day 3 and 6, pause sending on day 7, ask before deleting at day 60. */
export function dunningState(daysSinceFailure: number): 'retrying' | 'paused' | 'pending_deletion_notice' {
  if (daysSinceFailure < 7) return 'retrying';
  if (daysSinceFailure < 60) return 'paused';
  return 'pending_deletion_notice';
}

export const PLANS = {
  solo: { monthlyCents: 4900, homes: 300 },
  pro: { monthlyCents: 9900, homes: 1000 },
  team: { monthlyCentsPerSeat: 7900, minSeats: 3 },
} as const;
