import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRulesV1 } from '../src/scoring/rules-v1.js';
import { equityMilestoneCrossed, pickLeadInsight } from '../src/insights/picker.js';
import { summarizeRadar, type RadarRow } from '../src/radar/summarize.js';
import { estimateNextRenewal } from '../src/renewal/estimate.js';
import { parseCsv } from '../src/import/csv.js';
import { detectColumns, parseDate, parseEmail, parseMoney, parsePhone, parsePostalCode, parseProvince } from '../src/import/normalize.js';

test('score: renewal + equity + check-in, top 3 reasons, clamped', () => {
  const s = scoreRulesV1({
    renewal: { monthsUntil: 5, confidence: 'medium' },
    equity: { mid: 420_000, percentMid: 0.45, confidence: 'medium' },
    yearsOwned: 9,
    checkin: { moving12m: true },
  });
  assert.equal(s.score, 93); // 35 + 26 + 13 + 9 + 10
  assert.equal(s.reasons.length, 3);
  assert.equal(s.reasons[0]!.key, 'checkin_moving');
});

test('score: cooldown and do-not-contact', () => {
  const s = scoreRulesV1({ renewal: { monthsUntil: 10, confidence: 'low' }, daysSinceAgentContact: 3 });
  assert.equal(s.score, 0); // 12 - 15 -> clamped
  assert.equal(scoreRulesV1({ doNotContact: true }).score, null);
});

test('insight picker and milestones', () => {
  assert.equal(pickLeadInsight({ renewalMonthsUntil: 4, renewalConfirmed: false, equityMilestoneCrossed: true, valueChangePctMoM: 0.05, isPurchaseAnniversaryMonth: true }), 'renewal');
  assert.equal(pickLeadInsight({ renewalMonthsUntil: 30, renewalConfirmed: false, equityMilestoneCrossed: false, valueChangePctMoM: -0.031, isPurchaseAnniversaryMonth: false }), 'value_change');
  assert.equal(equityMilestoneCrossed(248_000, 252_000), 250_000);
  assert.equal(equityMilestoneCrossed(252_000, 260_000), null);
});

test('radar summary counts call-today and consent recovery', () => {
  const asOf = '2026-12-04';
  const mk = (closing: string, equityMid: number | null, electronic: boolean): RadarRow => ({
    hasValidAddress: true,
    renewal: estimateNextRenewal({ asOf, closingDate: closing }),
    equity: equityMid == null ? null : ({ equityMid } as RadarRow['equity']),
    outreach: { primary: electronic ? 'email' : 'mail', allowed: electronic ? ['email', 'mail'] : ['mail'], needsConsentRecovery: !electronic, callNeedsDnclCheck: !electronic },
  });
  const s = summarizeRadar([mk('2022-04-29', 300_000, false), mk('2022-09-01', 100_000, true), mk('2024-01-15', 500_000, true)]);
  assert.equal(s.renewingNext12m, 2);
  assert.equal(s.callToday, 1);
  assert.equal(s.needsConsentRecovery, 1);
  assert.equal(s.reachableByEmailOrText, 2);
  assert.deepEqual(Object.keys(s.renewalsByMonth), ['2027-04', '2027-09']);
});

test('CSV parser handles quotes, embedded commas/newlines, BOM, CRLF', () => {
  const text = '﻿Name,Address,Closing Date\r\n"Smith, Jane","12 Main St\nUnit 4",2022-04-29\r\nBob,"5 ""Oak"" Ave",29/04/2022\r\n';
  const p = parseCsv(text);
  assert.deepEqual(p.headers, ['Name', 'Address', 'Closing Date']);
  assert.equal(p.rows[0]!['Name'], 'Smith, Jane');
  assert.equal(p.rows[0]!['Address'], '12 Main St\nUnit 4');
  assert.equal(p.rows[1]!['Address'], '5 "Oak" Ave');
  assert.equal(p.errors.length, 0);
});

test('column detection and field parsing', () => {
  const map = detectColumns(['First Name', 'Last_Name', 'E-mail', 'Cell', 'Property Address', 'Postal Code', 'Close Date', 'Sold Price']);
  assert.equal(map.firstName, 'First Name');
  assert.equal(map.lastName, 'Last_Name');
  assert.equal(map.closingDate, 'Close Date');
  assert.equal(map.purchasePrice, 'Sold Price');

  assert.equal(parseDate('29/04/2022').value, '2022-04-29');
  assert.equal(parseDate('04/05/2022').ambiguous, true);
  assert.equal(parseDate('04/05/2022', true).value, '2022-05-04');
  assert.equal(parseDate('2022-02-30').error, 'Invalid date');
  assert.equal(parseMoney('$1,250,000').value, 1_250_000);
  assert.equal(parseMoney('1.2M').value, 1_200_000);
  assert.equal(parseMoney('849 900').value, 849_900);
  assert.equal(parsePostalCode('m5v3l9').value, 'M5V 3L9');
  assert.equal(parsePostalCode('D5V 3L9').value, null);
  assert.equal(parsePhone('(416) 555-0199').value, '+14165550199');
  assert.equal(parsePhone('1-416-055-0199').value, null);
  assert.equal(parseEmail(' Jane@Example.ca ').value, 'jane@example.ca');
  assert.equal(parseProvince('Ontario').value, 'ON');
});
