import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maxPurchasePrice, ontarioLandTransferTax, qualifyingRate } from '../src/affordability/purchasing-power.js';
import { equityOptions, moveUpPower } from '../src/affordability/equity-explorer.js';
import { monthlyPayment } from '../src/mortgage/canadian.js';
import { insurancePremiumRate } from '../src/mortgage/down-payment.js';
import { areaMarketStats, classifySnlr } from '../src/market/temperature.js';
import { mapResoRecord, type ListingRecord } from '../src/feeds/reso.js';
import { buildOpportunityLists, type ContactSnapshot } from '../src/lists/opportunities.js';
import { buildDigest, pickCheckin } from '../src/digest/build.js';
import { estimateNextRenewal } from '../src/renewal/estimate.js';
import { buildMultiSourceView } from '../src/valuation/sources.js';
import { rentEstimate } from '../src/valuation/rent.js';

const close = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('stress test qualifying rate', () => {
  close(qualifyingRate(0.0449), 0.0649, 1e-12);
  assert.equal(qualifyingRate(0.03), 0.0525);
});

test('Ontario land transfer tax brackets', () => {
  assert.equal(ontarioLandTransferTax(500_000), 6_475);
  assert.equal(ontarioLandTransferTax(1_000_000), 16_475);
  assert.equal(ontarioLandTransferTax(2_500_000), 48_975);
  assert.equal(ontarioLandTransferTax(50_000), 250);
});

test('max purchase price respects GDS/TDS at the boundary and fails just above', () => {
  const input = { annualIncome: 150_000, monthlyDebtPayments: 500, cashAvailable: 200_000, contractRate: 0.0449, purchaseDate: '2027-01-15' };
  const r = maxPurchasePrice(input)!;
  assert.ok(r.maxPrice > 500_000 && r.maxPrice < 1_200_000, `price ${r.maxPrice}`);
  const ltv = (r.maxPrice - r.downPayment) / r.maxPrice;
  const principal = ltv > 0.8 ? (r.maxPrice - r.downPayment) * (1 + insurancePremiumRate(ltv)) : r.maxPrice - r.downPayment;
  close(principal, r.mortgage, 0.01);
  const amort = (r.insured ? 25 : 30) * 12;
  const housing = monthlyPayment(r.mortgage, 0.0649, amort) + (r.maxPrice * 0.0075) / 12 + 100;
  const income = 150_000 / 12;
  assert.ok(housing / income <= 0.39 + 1e-9 && (housing + 500) / income <= 0.44 + 1e-9);
  // binding constraint is within 0.5% of its limit
  const tight = r.bindingConstraint === 'gds' ? housing / income : (housing + 500) / income;
  const limit = r.bindingConstraint === 'gds' ? 0.39 : 0.44;
  assert.ok(limit - tight < 0.005, `${r.bindingConstraint} ${tight}`);
  assert.equal(maxPurchasePrice({ ...input, annualIncome: 0 }), null);
});

test('small cash means the down payment rule binds', () => {
  const r = maxPurchasePrice({ annualIncome: 400_000, monthlyDebtPayments: 0, cashAvailable: 30_000, contractRate: 0.045, purchaseDate: '2027-01-15' })!;
  assert.equal(r.bindingConstraint, 'down_payment');
  assert.equal(r.maxPrice, 550_000); // 25k on first 500k + 10% of 50k = 30k
});

test('equity explorer: refinance 80%, HELOC capped at 65%, net proceeds, penalty note', () => {
  const a = equityOptions({ value: 1_000_000, mortgageBalance: 400_000, monthsToMaturity: 5 });
  assert.equal(a.cashOutRefinanceMax, 400_000);
  assert.equal(a.helocLimit, 400_000);
  assert.equal(a.netSaleProceeds, 546_000);
  assert.equal(a.penaltyFreeNow, false);
  const b = equityOptions({ value: 1_000_000, mortgageBalance: 100_000, monthsToMaturity: 0 });
  assert.equal(b.helocLimit, 650_000);
  assert.equal(b.penaltyFreeNow, true);
});

test('move-up power uses sale proceeds and Ontario LTT', () => {
  const r = moveUpPower({
    annualIncome: 220_000, monthlyDebtPayments: 600, contractRate: 0.0449, purchaseDate: '2027-04-01', province: 'ON',
    equity: { value: 1_100_000, mortgageBalance: 420_000, monthsToMaturity: 0 },
  })!;
  assert.ok(r.maxPrice > 1_100_000, `move-up ${r.maxPrice}`);
  assert.equal(r.landTransferTaxIncluded, true);
  close(r.closingCosts, 2_500 + ontarioLandTransferTax(r.maxPrice), 1);
});

test('market temperature uses CREA 45-65% bands', () => {
  assert.equal(classifySnlr(0.44), 'buyers');
  assert.equal(classifySnlr(0.52), 'balanced');
  assert.equal(classifySnlr(0.7), 'sellers');
  const mk = (key: string, status: string, listDate: string, extra: Record<string, unknown> = {}) =>
    mapResoRecord({ ListingKey: key, StandardStatus: status, ListingContractDate: listDate, ...extra }, 'vow')!;
  const listings: ListingRecord[] = [
    ...Array.from({ length: 10 }, (_, i) => mk(`n${i}`, 'Active', '2026-10-05')),
    ...Array.from({ length: 5 }, (_, i) => mk(`s${i}`, 'Closed', '2026-09-10', { CloseDate: '2026-11-10', ListPrice: 1_000_000, ClosePrice: 980_000 })),
    mk('lease1', 'Active', '2026-10-05', { TransactionType: 'For Lease' }),
  ];
  const s = areaMarketStats(listings, '2026-09-04', '2026-12-03');
  assert.equal(s.newListings, 15);
  assert.equal(s.sales, 5);
  close(s.snlr!, 1 / 3, 1e-9);
  assert.equal(s.temperature, 'buyers');
  assert.equal(s.medianSaleToList, 0.98);
  assert.equal(s.activeListings, 10);
});

test('rent estimate from leased comparables', () => {
  const lease = (k: string, rent: number, dLat: number) =>
    mapResoRecord({ ListingKey: k, StandardStatus: 'Closed', TransactionType: 'For Lease', ClosePrice: rent, CloseDate: '2026-10-01', Latitude: 43.65 + dLat, Longitude: -79.4, PropertySubType: 'Condo Apartment', BedroomsTotal: 2, LivingArea: 800 }, 'vow')!;
  const r = rentEstimate({ latitude: 43.65, longitude: -79.4, propertyType: 'condo_apt', sqft: 800, beds: 2 }, [lease('a', 2900, 0.001), lease('b', 3000, 0.002), lease('c', 3100, 0.003)], '2026-12-04')!;
  assert.equal(r.comps, 3);
  assert.ok(r.mid >= 2900 && r.mid <= 3100);
});

test('opportunity lists', () => {
  const base: ContactSnapshot = { contactId: 'x', score: 10, renewalMonthsUntil: null, renewalConfidence: 'none', equityMid: null, equityPercentMid: null, possiblyMoved: false, needsConsentRecovery: false, cmaRequested: false, saidMoving: false, opens60d: 0, doNotContact: false };
  const lists = buildOpportunityLists([
    { ...base, contactId: 'a', score: 80, renewalMonthsUntil: 4, renewalConfidence: 'medium', equityMid: 300_000 },
    { ...base, contactId: 'b', score: 40, latestListingEvent: { type: 'expired', byOwnBrokerage: false, ageDays: 10 } },
    { ...base, contactId: 'c', score: 90, doNotContact: true, saidMoving: true },
    { ...base, contactId: 'd', score: 20, needsConsentRecovery: true, possiblyMoved: true },
  ]);
  assert.deepEqual(lists.renewing_6m, ['a']);
  assert.deepEqual(lists.equity_rich, ['a']);
  assert.deepEqual(lists.likely_to_move, ['a']);
  assert.deepEqual(lists.listing_expired, ['b']);
  assert.deepEqual(lists.said_moving, []);
  assert.deepEqual(lists.needs_consent, ['d']);
  assert.deepEqual(lists.moved, ['d']);
});

test('digest: VOW value hidden in email becomes a portal link; renewal leads; SMS is short', () => {
  const renewal = estimateNextRenewal({ asOf: '2026-12-04', closingDate: '2022-04-29' });
  const values = buildMultiSourceView([{ low: 950_000, mid: 1_000_000, high: 1_050_000, method: 'comparable_sales', asOf: '2026-12-01', confidenceScore: 0.8, provider: 'keyline_comps_v1', inputs: {} }]);
  const common = {
    values, valueIsFeedDerived: true, feedMarketAllowed: false, valueChangePctMoM: 0.01,
    equity: null, previousEquityMid: null, renewal, market: null, explorer: null,
    isPurchaseAnniversaryMonth: false, recentCheckins: [], portalUrl: 'https://app.example/h/t',
  };
  const email = buildDigest({ ...common, surface: 'email', feedValueAllowed: false });
  assert.equal(email.leadInsight, 'renewal');
  assert.equal(email.blocks[0]!.kind, 'renewal');
  assert.ok(email.blocks.some((b) => b.kind === 'value_link'));
  assert.ok(!email.blocks.some((b) => b.kind === 'value'));
  const portal = buildDigest({ ...common, surface: 'vow_portal', feedValueAllowed: true });
  assert.ok(portal.blocks.some((b) => b.kind === 'value'));
  const sms = buildDigest({ ...common, surface: 'sms', feedValueAllowed: false });
  assert.equal(sms.blocks.length, 2);
  assert.equal(pickCheckin(renewal, null, ['renewal_month']), 'moving_12m');
});
