/**
 * Canadian mortgage maths.
 *
 * Fixed-rate residential mortgages in Canada state interest "calculated
 * half-yearly, not in advance" (Interest Act, s. 6), so the monthly rate is
 * derived from semi-annual compounding: i = (1 + r/2)^(1/6) - 1.
 * Variable-rate mortgages are commonly compounded monthly: i = r/12.
 * Using r/12 for a fixed-rate mortgage (a common US-calculator mistake)
 * overstates interest and understates equity.
 */

export type Compounding = 'semi-annual' | 'monthly';

export interface RateSegment {
  /** Number of monthly payments made at this rate (for example, a 60-month term). */
  months: number;
  /** Nominal annual rate as a decimal, for example 0.0489 for 4.89%. */
  annualRate: number;
}

export function monthlyRate(annualRate: number, compounding: Compounding = 'semi-annual'): number {
  if (annualRate < 0) throw new Error('annualRate must be >= 0');
  if (compounding === 'semi-annual') return Math.pow(1 + annualRate / 2, 1 / 6) - 1;
  return annualRate / 12;
}

/** Blended monthly payment that fully repays `principal` over `amortizationMonths`. */
export function monthlyPayment(
  principal: number,
  annualRate: number,
  amortizationMonths: number,
  compounding: Compounding = 'semi-annual',
): number {
  if (principal <= 0) return 0;
  if (amortizationMonths <= 0) throw new Error('amortizationMonths must be > 0');
  const i = monthlyRate(annualRate, compounding);
  if (i === 0) return principal / amortizationMonths;
  return (principal * i) / (1 - Math.pow(1 + i, -amortizationMonths));
}

/** Outstanding balance after `monthsPaid` payments at a single rate. */
export function balanceAfter(
  principal: number,
  annualRate: number,
  amortizationMonths: number,
  monthsPaid: number,
  compounding: Compounding = 'semi-annual',
): number {
  if (principal <= 0) return 0;
  const k = Math.min(Math.max(monthsPaid, 0), amortizationMonths);
  const i = monthlyRate(annualRate, compounding);
  if (i === 0) return Math.max(principal - (principal / amortizationMonths) * k, 0);
  const pmt = monthlyPayment(principal, annualRate, amortizationMonths, compounding);
  const growth = Math.pow(1 + i, k);
  return Math.max(principal * growth - (pmt * (growth - 1)) / i, 0);
}

/**
 * Balance after a sequence of terms at different rates. At each renewal the
 * payment is recalculated on the remaining balance over the remaining
 * amortization, which is how standard Canadian renewals work.
 */
export function balanceWithRenewals(
  principal: number,
  amortizationMonths: number,
  segments: RateSegment[],
  compounding: Compounding = 'semi-annual',
): number {
  let balance = principal;
  let remaining = amortizationMonths;
  for (const seg of segments) {
    if (balance <= 0 || remaining <= 0) return 0;
    const paid = Math.min(seg.months, remaining);
    balance = balanceAfter(balance, seg.annualRate, remaining, paid, compounding);
    remaining -= paid;
  }
  return Math.max(balance, 0);
}
