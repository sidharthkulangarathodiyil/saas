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
  renewalMonths?: number | null;
  valueChangePct?: number | null;   // since last report
  reportOpens14d?: number;
  canCall: boolean;
  canEmail: boolean;
  doneToday?: boolean;
}

export interface TodayItem { contactId: string; name: string; reason: string; action: 'call' | 'email' | 'reply'; weight: number }

export const TODAY_MAX = 6;

function reasonFor(p: TodayPerson): { reason: string; weight: number } | null {
  const first = p.name.split(' ')[0] ?? p.name;
  if (p.replyWaiting) return { reason: `${first} replied to you`, weight: 100 };
  const e = p.homeEvent;
  if (e && e.ageDays <= 14 && !e.byOwnBrokerage) {
    if (e.type === 'listed' || e.type === 'relisted') return { reason: `${first}'s home was just listed with another brokerage`, weight: 90 };
    if (e.type === 'expired' || e.type === 'terminated' || e.type === 'withdrawn') return { reason: `${first}'s listing came off the market`, weight: 85 };
    if (e.type === 'sold') return { reason: `${first}'s home sold. Ask what's next`, weight: 70 };
  }
  if (p.renewalMonths != null && p.renewalMonths >= 0 && p.renewalMonths <= 6) return { reason: `${first}'s mortgage renews in about ${Math.max(1, Math.round(p.renewalMonths))} months`, weight: 60 };
  if ((p.reportOpens14d ?? 0) >= 3) return { reason: `${first} opened their report ${p.reportOpens14d} times`, weight: 55 };
  if (p.valueChangePct != null && Math.abs(p.valueChangePct) >= 0.05) {
    return { reason: `${first}'s home value ${p.valueChangePct > 0 ? 'went up' : 'went down'} ${Math.round(Math.abs(p.valueChangePct) * 100)}%`, weight: 40 };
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
    items.push({ contactId: p.contactId, name: p.name, reason: r.reason, action, weight: r.weight });
  }
  items.sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));
  return { focus: items.slice(0, max), moreWaiting: Math.max(0, items.length - max) };
}
