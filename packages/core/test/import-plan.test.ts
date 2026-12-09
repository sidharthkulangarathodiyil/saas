import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planImport } from '../src/import/plan.js';

const CSV = `Name,Email,Phone,Address,City,Province,Postal Code,Closing Date,Sale Price
Priya Sharma,PRIYA@example.com,(905) 555-0101,214 Lakeshore Rd E,Oakville,Ontario,l6j 1h4,2025-03-03,"$1,250,000"
Daniel Wong,daniel@example.com,,41 Elmwood Ave N,Mississauga,ON,L5G 3K1,03/04/2021,968000
Priya S.,priya@example.com,,,,,,,
No Contact,,,,,,,,
Bad Email,bad@,,,,,,,`;

test('import plan: reads, normalises, flags problems, skips in-file duplicates', () => {
  const p = planImport(CSV);
  assert.equal(p.ready.length, 1);
  const priya = p.ready[0]!;
  assert.equal(priya.email, 'priya@example.com');
  assert.equal(priya.firstName, 'Priya'); assert.equal(priya.lastName, 'Sharma');
  assert.equal(priya.purchasePrice, 1250000);
  assert.equal(priya.consentBasis, 'implied_ebr_transaction');
  assert.equal(p.needsDayFirst, true);
  assert.ok(p.problems.some((x) => x.line === 3 && x.field === 'closingDate'));
  assert.ok(p.problems.some((x) => x.line === 5));
  assert.ok(p.problems.some((x) => x.line === 6 && x.field === 'email'));
  assert.equal(p.duplicatesInFile, 1);
});

test('import plan: day-first answer resolves ambiguous dates', () => {
  const p = planImport(CSV, { dayFirst: true });
  const daniel = p.ready.find((r) => r.lastName === 'Wong');
  assert.equal(daniel?.closingDate, '2021-04-03');
});
