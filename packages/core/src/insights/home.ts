/**
 * Plain-language insights for a client's home, shown on the profile and used in the monthly email.
 * Deterministic and explainable: every sentence comes from a number we hold. (A language model can later
 * rewrite these for tone, never invent new facts: see the switchable AI layer.)
 */
export interface HomeFacts {
  firstName: string;
  purchasePrice?: number | null;
  closingDate?: string | null;     // YYYY-MM-DD
  valueLow?: number | null; valueMid?: number | null; valueHigh?: number | null;
  equityMid?: number | null;
  renewalMonth?: string | null;    // YYYY-MM-DD (first of month)
  nearbySold?: { price: number; date: string; distanceM: number }[];
  opensLast30?: number;
  lastOpenedDaysAgo?: number | null;
}
export interface Insight { tone: 'up' | 'neutral' | 'act'; text: string }

const k = (n: number) => `$${Math.round(n / 1000).toLocaleString('en-CA')}K`;
const years = (from: string, today: string) => (Date.parse(today) - Date.parse(from)) / (365.25 * 864e5);

export function homeInsights(f: HomeFacts, today: string): Insight[] {
  const out: Insight[] = [];
  if (f.purchasePrice && f.valueMid && f.closingDate) {
    const gain = f.valueMid - f.purchasePrice, pct = Math.round((gain / f.purchasePrice) * 100), y = years(f.closingDate, today);
    if (y >= 0.5) out.push({ tone: gain >= 0 ? 'up' : 'neutral', text: `${gain >= 0 ? 'Up' : 'Down'} about ${k(Math.abs(gain))} (${Math.abs(pct)}%) since ${f.firstName} bought ${y >= 1.5 ? `${Math.round(y)} years ago` : 'last year'}.` });
  }
  if (f.equityMid && f.equityMid > 0) out.push({ tone: 'neutral', text: `Probably owns about ${k(f.equityMid)} of the home outright.` });
  if (f.renewalMonth) {
    const m = Math.round((Date.parse(f.renewalMonth) - Date.parse(today)) / (30.44 * 864e5));
    if (m >= 0 && m <= 6) out.push({ tone: 'act', text: `Mortgage likely renews in ${m <= 1 ? 'about a month' : `${m} months`}: a natural time to talk options.` });
  }
  const recent = (f.nearbySold ?? []).filter((s) => s.distanceM <= 1000);
  if (recent.length) {
    const top = Math.max(...recent.map((s) => s.price));
    out.push({ tone: 'neutral', text: `${recent.length} similar ${recent.length === 1 ? 'home' : 'homes'} sold within 1 km recently, the highest at ${k(top)}.` });
  }
  if ((f.opensLast30 ?? 0) >= 3) out.push({ tone: 'act', text: `Opened their home report ${f.opensLast30} times this month: interest is rising.` });
  else if (f.lastOpenedDaysAgo != null && f.lastOpenedDaysAgo <= 2) out.push({ tone: 'act', text: `Looked at their home report ${f.lastOpenedDaysAgo === 0 ? 'today' : f.lastOpenedDaysAgo === 1 ? 'yesterday' : '2 days ago'}.` });
  return out.slice(0, 4);
}

/** Next occurrence of a yearly date (birthday, home anniversary) on or after today, and days until it. */
export function nextYearly(date: string, today: string): { on: string; days: number; years: number } {
  const t = new Date(today + 'T12:00:00Z'), d = new Date(date + 'T12:00:00Z');
  let y = t.getUTCFullYear();
  const make = (yy: number) => { const m = d.getUTCMonth(), day = Math.min(d.getUTCDate(), new Date(Date.UTC(yy, m + 1, 0)).getUTCDate()); return new Date(Date.UTC(yy, m, day, 12)); };
  let n = make(y);
  if (n < t && n.toISOString().slice(0, 10) !== today) n = make(++y);
  return { on: n.toISOString().slice(0, 10), days: Math.round((n.getTime() - t.getTime()) / 864e5), years: y - d.getUTCFullYear() };
}

/** Turns stored facts into the optional email sections: purchase, equity, nearby sales, insight lines, a key-date greeting. */
export function reportSections(f: { firstName: string; purchase: { price: number; year: number; date: string } | null; equityMid: number | null; renewalMonth: string | null;
  nearbySold: { address: string; price: number; date: string; distanceM: number }[]; birthday: string | null; valueMid: number | null }, today: string) {
  const insights = homeInsights({ firstName: 'you', purchasePrice: f.purchase?.price ?? null, closingDate: f.purchase?.date ?? null, valueMid: f.valueMid,
    equityMid: null, renewalMonth: f.renewalMonth, nearbySold: f.nearbySold }, today)
    // Written to the homeowner: skip the gain line (shown as a stat) and rephrase "since you bought".
    .filter((x) => !x.text.startsWith('Up about') && !x.text.startsWith('Down about')).map((x) => x.text.replace(/^Mortgage likely renews/, 'Your mortgage likely renews').replace(': a natural time to talk options.', '. Happy to walk through your options.'));
  let keyDate: string | null = null;
  const m = today.slice(5, 7);
  if (f.purchase && f.purchase.date.slice(5, 7) === m) { const y = Number(today.slice(0, 4)) - f.purchase.year; if (y >= 1) keyDate = `Happy ${y}-year home anniversary this month, ${f.firstName}!`; }
  if (f.birthday && f.birthday.slice(5, 7) === m) keyDate = `Happy birthday this month, ${f.firstName}!`;
  return { purchase: f.purchase ? { price: f.purchase.price, year: f.purchase.year } : null, equityMid: f.equityMid,
    nearbySold: f.nearbySold.slice(0, 3).map((s) => ({ address: s.address, price: s.price, date: s.date })), insights, keyDate };
}
