import { test } from 'node:test';
import assert from 'node:assert/strict';
import { can, seatsUsed, type Actor } from '../src/accounts/roles.js';
import { handleInboundSms, parseSmsKeyword } from '../src/messaging/sms-keywords.js';
import { sendingHealth, warmupCap } from '../src/messaging/sending-health.js';
import { mergePeople, looksLikeSamePerson, type PersonRecord } from '../src/people/merge.js';
import { applyNextStep, onHomeSold } from '../src/people/home-sold.js';
import { priceWithTax, dunningState } from '../src/billing/tax.js';
import { areaStats, areaStory, median } from '../src/market/area-stats.js';
import { nextQuestions, applyOwnerAnswer, rangeHalfWidth } from '../src/valuation/questions.js';
import { pickReport, type AutoSettings } from '../src/reports/auto-rules.js';

const agent: Actor = { userId: 'u1', orgId: 'o1', role: 'agent' };
test('roles: agents act only on their own book, never across tenants', () => {
  assert.ok(can(agent, 'message.send', { orgId: 'o1', ownerUserId: 'u1' }));
  assert.ok(!can(agent, 'message.send', { orgId: 'o1', ownerUserId: 'u2' }));
  assert.ok(!can(agent, 'people.read', { orgId: 'o2' }));
  assert.ok(!can(agent, 'brokerage.brand'));
});
test('roles: assistant works on the lead book; broker cannot send as agents', () => {
  const asst: Actor = { userId: 'a', orgId: 'o1', role: 'assistant', worksForUserId: 'u1' };
  assert.ok(can(asst, 'message.send', { orgId: 'o1', ownerUserId: 'u1' }));
  assert.ok(!can(asst, 'message.send', { orgId: 'o1', ownerUserId: 'u9' }));
  assert.ok(!can(asst, 'billing.manage'));
  const bor: Actor = { userId: 'b', orgId: 'o1', role: 'broker_of_record' };
  assert.ok(can(bor, 'compliance.log.export'));
  assert.ok(!can(bor, 'message.send'));
  assert.equal(seatsUsed(['agent', 'team_lead', 'assistant', 'viewer']), 2);
});
test('office manager limited to own office', () => {
  const om: Actor = { userId: 'm', orgId: 'o1', officeId: 'oak', role: 'office_manager' };
  assert.ok(can(om, 'brokerage.approvals', { orgId: 'o1', officeId: 'oak' }));
  assert.ok(!can(om, 'brokerage.approvals', { orgId: 'o1', officeId: 'mis' }));
});

test('sms keywords: English and French, punctuation tolerant', () => {
  assert.equal(parseSmsKeyword(' stop. '), 'stop');
  assert.equal(parseSmsKeyword('Arrêt'), 'stop');
  assert.equal(parseSmsKeyword('START'), 'start');
  assert.equal(parseSmsKeyword('is it still available?'), 'none');
  const r = handleInboundSms('STOP', 'Sidharth K.', false);
  assert.equal(r.smsAllowed, false); assert.ok(r.reply?.includes('START')); assert.equal(r.toAgent, false);
  assert.equal(handleInboundSms('STOP', 'S', true).reply, undefined);
  const q = handleInboundSms('Is it available?', 'S', false);
  assert.equal(q.toAgent, true); assert.equal(q.smsAllowed, undefined);
});

test('sending health: pauses above 0.1% complaints, judges small senders by count', () => {
  assert.equal(sendingHealth({ delivered: 3300, complaints: 6, hardBounces: 5 }).state, 'paused');
  assert.equal(sendingHealth({ delivered: 3300, complaints: 1, hardBounces: 5 }).state, 'ok');
  assert.equal(sendingHealth({ delivered: 120, complaints: 1, hardBounces: 0 }).state, 'watch');
  assert.equal(sendingHealth({ delivered: 120, complaints: 3, hardBounces: 0 }).state, 'paused');
  assert.equal(warmupCap(0, 1000), 50); assert.equal(warmupCap(3, 1000), 400); assert.equal(warmupCap(9, 1000), 1000);
});

const P = (id: string, over: Partial<PersonRecord> = {}): PersonRecord => ({
  id, fields: {}, emails: [], phones: [],
  permissions: { emailUnsubscribed: false, smsStopped: false, doNotCall: false }, ...over,
});
test('merge: picks fields, a "no" always wins, earliest express consent kept', () => {
  const a = P('a', { fields: { name: 'Hannah Kim', home: '9 Oriole Cres' }, emails: ['hannah.k@outlook.com'], phones: ['(905) 555-0101'],
    permissions: { emailExpressAt: '2026-10-12', emailUnsubscribed: false, smsStopped: false, doNotCall: false } });
  const b = P('b', { fields: { name: 'H. Kim' }, emails: ['HannahKim@gmail.com'], phones: ['+1 905 555 0101'],
    permissions: { emailExpressAt: '2025-01-01', emailUnsubscribed: false, smsStopped: true, doNotCall: false } });
  assert.ok(looksLikeSamePerson(a, b));
  const m = mergePeople(a, b, { name: 'a' });
  assert.equal(m.fields.name, 'Hannah Kim'); assert.equal(m.fields.home, '9 Oriole Cres');
  assert.equal(m.permissions.smsStopped, true);
  assert.equal(m.permissions.emailExpressAt, '2025-01-01');
  assert.deepEqual(m.emails, ['hannah.k@outlook.com', 'hannahkim@gmail.com']);
});

test('home sold: report pauses, next steps switch plans', () => {
  assert.equal(onHomeSold().homeReport, 'paused');
  assert.deepEqual(applyNextStep('buyer'), { homeReport: 'off', areaReport: true, savedSearch: true });
  assert.equal(applyNextStep('stop').areaReport, false);
});

test('tax: Ontario Solo is $55.37; BC and Quebec lines separate', () => {
  assert.equal(priceWithTax(4900, 'ON').totalCents, 5537);
  assert.deepEqual(priceWithTax(4900, 'BC').lines.map((l) => l.cents), [245, 343]);
  assert.equal(priceWithTax(4900, 'QC').totalCents, 4900 + 245 + 489);
  assert.equal(dunningState(2), 'retrying'); assert.equal(dunningState(7), 'paused'); assert.equal(dunningState(61), 'pending_deletion_notice');
});

test('area stats: median not mean, thin areas hide price, story matches numbers', () => {
  assert.equal(median([1, 100, 3]), 3); assert.equal(median([1, 2, 3, 4]), 2.5);
  const sale = (p: number, d: number) => ({ soldPrice: p, listPrice: p - 10000, daysOnMarket: d, sqft: 1500 });
  const now = { sales: [sale(1.1e6, 30), sale(1.2e6, 25), sale(1.15e6, 28), sale(5e6, 40), sale(1.18e6, 27)], newListings: 58, activeNow: 142, priceCuts: 31 };
  const prior = { sales: [sale(1.15e6, 20), sale(1.16e6, 22), sale(1.17e6, 25), sale(1.14e6, 21), sale(1.18e6, 23)], newListings: 56, activeNow: 127, priceCuts: 26 };
  const s = areaStats(now, prior);
  assert.equal(s.medianPrice, 1.18e6);
  assert.equal(s.domChangeDays, 6);
  assert.equal(s.soldOverAsking, 1);
  assert.match(areaStory(s), /Buyers have a little more room/);
  assert.equal(areaStats({ ...now, sales: now.sales.slice(0, 2) }, prior).medianPrice, undefined);
});

test('value questions: skip what is known or irrelevant, max 3, owner wins', () => {
  assert.deepEqual(nextQuestions({}, 0), ['homeType', 'beds', 'baths']);
  assert.deepEqual(nextQuestions({ homeType: 'condo', beds: 2, baths: 2 }, 0), ['workSinceLastSale', 'sqft']);
  assert.deepEqual(nextQuestions({ homeType: 'semi', beds: 3, baths: 2 }, 2), ['basementFinished']);
  const f = applyOwnerAnswer({ beds: 3, source: { beds: 'feed' } }, 'beds', 4);
  assert.equal(f.beds, 4); assert.equal(f.source?.beds, 'owner');
  assert.ok(rangeHalfWidth({}, 6) > rangeHalfWidth({ homeType: 'semi', beds: 3, baths: 2, basementFinished: true, workSinceLastSale: [] }, 6));
});

const S: AutoSettings = { ownersHomeReport: true, viewedAreaReport: true, savedSearchAreaReport: true, everyMonths: 1 };
test('auto reports: permission, 24h grace, one per period, right report', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  const base = { addedAt: '2026-11-01T00:00:00Z', canEmail: true, ownsHome: false };
  assert.deepEqual(pickReport({ ...base, canEmail: false }, S, now), { kind: 'none', why: 'no_permission' });
  assert.equal(pickReport({ ...base, addedAt: '2026-12-05T00:00:00Z', ownsHome: true }, S, now).kind, 'none');
  assert.deepEqual(pickReport({ ...base, ownsHome: true }, S, now), { kind: 'home' });
  assert.deepEqual(pickReport({ ...base, ownsHome: true, lastReportAt: '2026-12-01T09:00:00Z' }, S, now), { kind: 'none', why: 'not_due' });
  assert.deepEqual(pickReport({ ...base, mostViewedArea: 'Port Credit', savedSearchArea: 'Mineola' }, S, now), { kind: 'area', area: 'Mineola', from: 'saved_search' });
  assert.deepEqual(pickReport({ ...base, ownsHome: true, homeReportPaused: true }, S, now), { kind: 'none', why: 'home_paused' });
});

test('home reporting is due after 30 elapsed days, not on a calendar change', () => {
  const settings = { ownersHomeReport: true, viewedAreaReport: false, savedSearchAreaReport: false, everyMonths: 1 };
  const person = { addedAt: '2025-01-01T10:00:00Z', ownsHome: true, canEmail: true, lastReportAt: '2026-01-31T15:00:00Z' };
  assert.deepEqual(pickReport(person, settings, new Date('2026-02-01T15:00:00Z')), { kind: 'none', why: 'not_due' });
  assert.deepEqual(pickReport(person, settings, new Date('2026-03-02T15:00:00Z')), { kind: 'home' });
});
