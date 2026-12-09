/**
 * Turns contacts + sold comparables into everything the dashboard shows,
 * using packages/core only. In production this runs server-side and the
 * dashboard receives the same ContactView shape from the API.
 */
import {
  estimateNextRenewal, compsValuation, buildMultiSourceView, estimateEquity, scoreRulesV1,
  cemPermission, callPermission, decideOutreach, equityOptions, buildOpportunityLists,
  type ConsentEvent, type RenewalEstimate, type EquityEstimate, type ScoreResult, type OutreachDecision,
  type CemPermission, type CallPermission, type EquityOptions, type MultiSourceView, type OpportunityList,
  type ContactSnapshot, type Valuation,
} from '../../../packages/core/src/index.js';
import { rateLookup, type SampleContact, type SampleSale } from './data/sample.js';

export interface LoggedConsent { contactId: string; channel: 'all' | 'email' | 'sms'; date: string; how: string }

export interface ContactView {
  c: SampleContact;
  name: string;
  renewal: RenewalEstimate;
  value: Valuation | null;
  values: MultiSourceView;
  compsUsed: number;
  equity: EquityEstimate | null;
  explorer: EquityOptions | null;
  email: CemPermission;
  sms: CemPermission;
  call: CallPermission;
  outreach: OutreachDecision;
  score: ScoreResult;
  yearsOwned: number | null;
}

export function buildViews(contacts: SampleContact[], sales: SampleSale[], asOf: string, logged: LoggedConsent[]): ContactView[] {
  return contacts.map((c) => {
    const renewal = estimateNextRenewal({ asOf, closingDate: c.closingDate });
    const comps = compsValuation({
      subject: { latitude: c.latitude, longitude: c.longitude, propertyType: c.propertyType, sqft: c.sqft, beds: c.beds },
      sales, asOf,
    });
    const value = comps.valuation;
    const values = buildMultiSourceView(value ? [value] : []);

    const equity = value && c.closingDate && c.purchasePrice
      ? estimateEquity({ asOf, purchasePrice: c.purchasePrice, purchaseDate: c.closingDate, value, rateLookup, fallbackRate: 0.045 })
      : null;
    const explorer = value && equity
      ? equityOptions({ value: value.mid, mortgageBalance: equity.balanceMid, monthsToMaturity: renewal.monthsUntil })
      : null;

    const consents: ConsentEvent[] = [];
    if (c.closingDate && c.closingDate <= asOf) consents.push({ basis: 'implied_ebr_transaction', channel: 'all', date: c.closingDate });
    if (c.expressConsent) consents.push({ basis: 'express', channel: 'all', date: c.closingDate && c.closingDate <= asOf ? c.closingDate : asOf });
    for (const l of logged.filter((x) => x.contactId === c.id)) consents.push({ basis: 'express', channel: l.channel, date: l.date });
    const email = cemPermission(consents, [], 'email', asOf);
    const sms = cemPermission(consents, [], 'sms', asOf);
    const call = callPermission({
      asOf,
      lastTransactionDate: c.closingDate && c.closingDate <= asOf ? c.closingDate : null,
      expressCallConsentDate: logged.find((x) => x.contactId === c.id)?.date ?? null,
    });
    const outreach = decideOutreach({
      email, sms, call, hasEmail: !!c.email, hasMobile: !!c.phone, hasPhone: !!c.phone,
      hasMailingAddress: !c.possiblyMoved, doNotContact: false,
    });

    const yearsOwned = c.closingDate ? (Date.parse(asOf) - Date.parse(c.closingDate)) / (365.25 * 86_400_000) : null;
    const score = scoreRulesV1({
      renewal: { monthsUntil: renewal.monthsUntil, confidence: renewal.confidence },
      equity: equity ? { mid: equity.equityMid, percentMid: equity.equityPercentMid, confidence: equity.confidence } : null,
      yearsOwned,
      engagement: { opens60d: c.opens60d, portalViews30d: c.portalViews30d, positiveReplies90d: c.positiveReplies90d },
      checkin: { moving12m: c.saidMoving },
      daysSinceAgentContact: c.daysSinceAgentContact,
    });
    // Listing events are strong signals rules_v1 doesn't see yet.
    if (c.listingEvent && (c.listingEvent.type === 'expired' || c.listingEvent.type === 'terminated')) {
      score.reasons.unshift({ key: 'listing_off_market', text: `Listing ${c.listingEvent.type} ${c.listingEvent.ageDays} days ago (${c.listingEvent.brokerage})`, points: 40 });
      score.reasons = score.reasons.slice(0, 3);
      score.score = Math.min(100, (score.score ?? 0) + 40);
    }

    return { c, name: `${c.firstName} ${c.lastName}`, renewal, value, values, compsUsed: comps.compsUsed, equity, explorer, email, sms, call, outreach, score, yearsOwned };
  });
}

export function snapshots(views: ContactView[]): ContactSnapshot[] {
  return views.map((v) => ({
    contactId: v.c.id,
    score: v.score.score,
    renewalMonthsUntil: v.renewal.monthsUntil,
    renewalConfidence: v.renewal.confidence,
    equityMid: v.equity?.equityMid ?? null,
    equityPercentMid: v.equity?.equityPercentMid ?? null,
    latestListingEvent: v.c.listingEvent ? { type: v.c.listingEvent.type, byOwnBrokerage: false, ageDays: v.c.listingEvent.ageDays } : null,
    possiblyMoved: v.c.possiblyMoved,
    needsConsentRecovery: v.outreach.needsConsentRecovery,
    cmaRequested: v.c.cmaRequested,
    saidMoving: v.c.saidMoving === true,
    opens60d: v.c.opens60d,
    doNotContact: false,
  }));
}

export function lists(views: ContactView[]): Record<OpportunityList, string[]> {
  return buildOpportunityLists(snapshots(views));
}

/** Template draft (not AI): opening line from the top reason, channel-appropriate length. */
export function draftMessage(v: ContactView, agentFirstName: string): string {
  const top = v.score.reasons[0]?.key ?? '';
  const hook =
    top.startsWith('renewal') && v.renewal.renewalMonth
      ? `your mortgage term looks like it's coming up around ${monthLabel(v.renewal.renewalMonth)}. Renewal is a good moment to review your options, including whether your home still fits`
      : top === 'listing_off_market'
        ? `I noticed your home came off the market. If you're still thinking about a move, I'd be glad to share what's selling nearby and why`
        : top.startsWith('equity')
          ? `homes like yours in ${v.c.area} have held their value well, and you've likely built up a good amount of equity`
          : top === 'checkin_moving'
            ? `you mentioned you might move this year, so I put together a quick look at what's selling in ${v.c.area}`
            : `I was thinking of you and put together a quick update on your home in ${v.c.area}`;
  const close = v.outreach.primary === 'sms' ? 'Want me to send it over?' : 'Would a quick 10-minute call this week work?';
  return `Hi ${v.c.firstName}, it's ${agentFirstName}. ${hook[0]!.toUpperCase()}${hook.slice(1)}. ${close}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function monthLabel(isoMonth: string, short = false): string {
  const m = MONTHS[Number(isoMonth.slice(5, 7)) - 1]!;
  return `${short ? m.slice(0, 3) : m} ${isoMonth.slice(0, 4)}`;
}
export const money = (n: number) => (Math.abs(n) >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : `$${Math.round(n / 1000).toLocaleString('en-CA')}k`);
