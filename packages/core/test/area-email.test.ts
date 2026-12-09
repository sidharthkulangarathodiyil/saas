import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaStats } from '../src/market/area-stats.js';
import { renderAreaReport } from '../src/email/area-report.js';

test('area report email: story subject, tiles, footer; thin area hides price', () => {
  const sale = (p: number, d: number) => ({ soldPrice: p, listPrice: p, daysOnMarket: d });
  const stats = areaStats({ sales: [1, 2, 3, 4, 5].map((i) => sale(1e6 + i * 1e4, 30)), newListings: 58, activeNow: 142, priceCuts: 31 },
    { sales: [1, 2, 3, 4, 5].map((i) => sale(1e6, 22)), newListings: 50, activeNow: 120, priceCuts: 20 });
  const base = { firstName: 'Daniel', area: 'Port Credit', monthLabel: 'December', agentName: 'Sidharth K.', brokerageName: 'Test Realty Inc., Brokerage',
    mailingAddress: '1 Main St, Toronto ON', portalUrl: 'https://k/x', unsubscribeUrl: 'https://k/u/t', prefsUrl: 'https://k/p/t' };
  const e = renderAreaReport({ ...base, stats });
  assert.match(e.subject, /^Port Credit in December: Buyers have a little more room/);
  assert.match(e.html, /\$1,030,000/);
  assert.ok(e.text.includes('1 Main St, Toronto ON') && e.html.includes('https://k/u/t'));
  const thin = renderAreaReport({ ...base, stats: { ...stats, thin: true, medianPrice: undefined } });
  assert.match(thin.text, /Too few sales/);
});
