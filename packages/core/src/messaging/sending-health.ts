/**
 * Protects every agent's inbox reputation (and Keyline's shared domains).
 * Gmail/Yahoo ask senders to stay under 0.1% spam reports and never reach 0.3%.
 */
export interface SendStats {
  delivered: number;      // last 7 days
  complaints: number;     // spam reports, last 7 days
  hardBounces: number;    // last 7 days
}

export type HealthState = 'ok' | 'watch' | 'paused';

export const COMPLAINT_PAUSE = 0.001;   // 0.1%
export const BOUNCE_PAUSE = 0.04;       // 4%
/** Below this volume one complaint would swing the rate; judge on counts instead. */
export const MIN_SAMPLE = 1000;

export function sendingHealth(s: SendStats): { state: HealthState; complaintRate: number; bounceRate: number; reason?: string } {
  const sent = Math.max(s.delivered, 1);
  const complaintRate = s.complaints / sent;
  const bounceRate = s.hardBounces / sent;
  if (s.delivered >= MIN_SAMPLE ? complaintRate > COMPLAINT_PAUSE : s.complaints >= 3)
    return { state: 'paused', complaintRate, bounceRate, reason: 'spam_reports' };
  if (s.delivered >= 200 && bounceRate > BOUNCE_PAUSE)
    return { state: 'paused', complaintRate, bounceRate, reason: 'bounces' };
  if (complaintRate > COMPLAINT_PAUSE / 2 || bounceRate > BOUNCE_PAUSE / 2) return { state: 'watch', complaintRate, bounceRate };
  return { state: 'ok', complaintRate, bounceRate };
}

/**
 * Daily send cap while a new or resumed sender warms up: most engaged people first,
 * doubling each day from 50 until the full list fits.
 */
export function warmupCap(dayIndex: number, listSize: number): number {
  const cap = 50 * 2 ** Math.max(0, dayIndex);
  return Math.min(cap, listSize);
}
