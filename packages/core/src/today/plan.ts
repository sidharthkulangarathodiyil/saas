/**
 * Today: the few people worth a call or message right now, in order, each with one plain reason
 * and the one action that's allowed (call only if not on Do Not Call and within hours; else email; else nothing).
 */
export interface TodayPerson {
  contactId: string;
  name: string;
  /** Newest client-home event: their home was just listed, sold, expired... */
  homeEvent?: { type: 'listed' | 'price_change' | 'pending' | 'sold' | 'expired' | 'terminated' | 'withdrawn' | 'relisted'; ageDays: number; byOwnBrokerage: boolean };
  replyWaiting?: boolean;
  /** The agent asked to be reminded (after a call: "call back in a week") and that day has come. */
  followUpDue?: boolean;
  renewalMonths?: number | null;
  valueChangePct?: number | null;   // since last report
  reportOpens14d?: number;
  /** Links clicked in our emails, last 14 days. */
  clicks14d?: number;
  /** Times they came back to their homeowner portal, last 14 days. */
  portalVisits14d?: number;
  /** Days since they last opened, clicked, visited or replied. null = never (that we've seen). */
  daysSinceEngaged?: number | null;
  /** Tracked emails we sent them in the last 90 days. "Quiet" only means something if we've been reaching out. */
  emailsSent90d?: number;
  canCall: boolean;
  canEmail: boolean;
  doneToday?: boolean;
}

export type TodayKind = 'reply' | 'listed' | 'off_market' | 'sold' | 'follow_up' | 'renewal' | 'heating' | 'value' | 'quiet';
export interface TodayItem { contactId: string; name: string; reason: string; kind: TodayKind; action: 'call' | 'email' | 'reply'; weight: number }

/** Interest from what they did: an open is a glance, a click or a portal visit is a deliberate look. */
export function interestScore(p: Pick<TodayPerson, 'reportOpens14d' | 'clicks14d' | 'portalVisits14d'>): number {
  return (p.reportOpens14d ?? 0) + 2 * (p.clicks14d ?? 0) + 2 * (p.portalVisits14d ?? 0);
}
export const HEATING_SCORE = 3;
export const QUIET_DAYS = 90;

export function isHeating(p: TodayPerson): boolean { return interestScore(p) >= HEATING_SCORE; }
export function isQuiet(p: TodayPerson): boolean {
  return !isHeating(p) && (p.emailsSent90d ?? 0) >= 2 && (p.daysSinceEngaged == null || p.daysSinceEngaged >= QUIET_DAYS);
}

function times(n: number) { return n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`; }
function heatingReason(p: TodayPerson, first: string): string {
  const parts: string[] = [];
  if (p.portalVisits14d) parts.push(`checked their home ${times(p.portalVisits14d)}`);
  if (p.reportOpens14d) parts.push(`opened your emails ${times(p.reportOpens14d)}`);
  if (p.clicks14d) parts.push(`clicked through ${times(p.clicks14d)}`);
  return `${first} ${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')} in the last 2 weeks`;
}

export const TODAY_MAX = 6;

function reasonFor(p: TodayPerson): { reason: string; kind: TodayKind; weight: number } | null {
  const first = p.name.split(' ')[0] ?? p.name;
  if (p.replyWaiting) return { reason: `${first} replied to you`, kind: 'reply', weight: 100 };
  const e = p.homeEvent;
  if (e && e.ageDays <= 14 && !e.byOwnBrokerage) {
    if (e.type === 'listed' || e.type === 'relisted') return { reason: `${first}'s home was just listed with another brokerage`, kind: 'listed', weight: 90 };
    if (e.type === 'expired' || e.type === 'terminated' || e.type === 'withdrawn') return { reason: `${first}'s listing came off the market`, kind: 'off_market', weight: 85 };
    if (e.type === 'sold') return { reason: `${first}'s home sold. Ask what's next`, kind: 'sold', weight: 70 };
  }
  if (p.followUpDue) return { reason: `You planned to follow up with ${first} today`, kind: 'follow_up', weight: 75 };
  if (p.renewalMonths != null && p.renewalMonths >= 0 && p.renewalMonths <= 6) return { reason: `${first}'s mortgage renews in about ${Math.max(1, Math.round(p.renewalMonths))} months`, kind: 'renewal', weight: 60 };
  if (isHeating(p)) return { reason: heatingReason(p, first), kind: 'heating', weight: 55 };
  if (p.valueChangePct != null && Math.abs(p.valueChangePct) >= 0.05) {
    return { reason: `${first}'s home value ${p.valueChangePct > 0 ? 'went up' : 'went down'} ${Math.round(Math.abs(p.valueChangePct) * 100)}%`, kind: 'value', weight: 40 };
  }
  if (isQuiet(p)) {
    const d = p.daysSinceEngaged;
    return { reason: d == null ? `${first} hasn't opened anything yet. A personal note keeps you top of mind` : `${first} has been quiet for ${d} days. A personal note keeps you top of mind`, kind: 'quiet', weight: 15 };
  }
  return null;
}

export function planToday(people: TodayPerson[], max = TODAY_MAX): { focus: TodayItem[]; moreWaiting: number } {
  const items: TodayItem[] = [];
  for (const p of people) {
    if (p.doneToday) continue;
    const r = reasonFor(p);
    if (!r) continue;
    const action: TodayItem['action'] = p.replyWaiting ? 'reply' : p.canCall ? 'call' : p.canEmail ? 'email' : 'call';
    if (!p.replyWaiting && !p.canCall && !p.canEmail) continue; // no legal way to reach them
    items.push({ contactId: p.contactId, name: p.name, reason: r.reason, kind: r.kind, action, weight: r.weight });
  }
  items.sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));
  return { focus: items.slice(0, max), moreWaiting: Math.max(0, items.length - max) };
}

/** Whole-book picture for the dashboard: who we can reach, who's warming up, who's drifting. */
export function engagementSummary(people: TodayPerson[]): { total: number; enrolled: number; engaged30d: number; heating: number; quiet: number; renewalsSoon: number } {
  let enrolled = 0, engaged30d = 0, heating = 0, quiet = 0, renewalsSoon = 0;
  for (const p of people) {
    if (p.canEmail) enrolled++;
    if (p.daysSinceEngaged != null && p.daysSinceEngaged <= 30) engaged30d++;
    if (isHeating(p)) heating++;
    else if (isQuiet(p)) quiet++;
    if (p.renewalMonths != null && p.renewalMonths >= 0 && p.renewalMonths <= 4) renewalsSoon++;
  }
  return { total: people.length, enrolled, engaged30d, heating, quiet, renewalsSoon };
}
