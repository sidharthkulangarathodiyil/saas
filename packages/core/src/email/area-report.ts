/** Monthly area report email (people with no home on file: buyers, renters, leads). Same CASL footer rules. */
import type { AreaReportStats } from '../market/area-stats.js';
import { areaStory } from '../market/area-stats.js';
import type { RenderedEmail } from './home-report.js';

export interface AreaReportInput {
  firstName: string; area: string; monthLabel: string; stats: AreaReportStats;
  agentName: string; brokerageName: string; mailingAddress: string;
  portalUrl: string; unsubscribeUrl: string; prefsUrl: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');
const pct = (x?: number) => (x === undefined ? '' : `${x >= 0 ? '↑' : '↓'} ${Math.abs(Math.round(x * 100))}%`);

export function renderAreaReport(i: AreaReportInput): RenderedEmail {
  const s = i.stats, story = areaStory(s);
  const tiles: [string, string, string][] = [
    ['Homes for sale', String(s.activeNow), pct(s.activeChange)],
    ['New this month', String(s.newListings), pct(s.newListingsChange)],
    ['Typical days to sell', s.medianDom === undefined ? '—' : String(Math.round(s.medianDom)), s.domChangeDays === undefined ? '' : `${s.domChangeDays >= 0 ? '+' : ''}${Math.round(s.domChangeDays)} days`],
    ['Price cuts', String(s.priceCuts), pct(s.priceCutsChange)],
  ];
  const typical = s.thin || s.medianPrice === undefined ? null : money(s.medianPrice);
  const subject = `${i.area} in ${i.monthLabel}: ${story.split('.')[0]!.toLowerCase().replace(/^./, (c) => c.toUpperCase())}`;
  const footer = `You're getting this from ${i.agentName}, REALTOR®, ${i.brokerageName}, ${i.mailingAddress}.`;
  const text = [`Hi ${i.firstName},`, '', story, typical ? `Typical sold price: ${typical} ${pct(s.medianPriceChange)}` : 'Too few sales this month to show a typical price.',
    ...tiles.map(([l, v, c]) => `${l}: ${v} ${c}`), `\nSee the full report: ${i.portalUrl}`, `\nJust reply with any questions.\n${i.agentName}`,
    `\n--\n${footer}\nUnsubscribe: ${i.unsubscribeUrl}\nChange how often: ${i.prefsUrl}`].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f7f5fc;font-family:Poppins,Arial,sans-serif;color:#14121f"><div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#fff;border-radius:24px;padding:32px;border:1px solid #e6e1f0">
<p style="margin:0 0 6px;font-size:13px;color:#5c5870;text-transform:uppercase;letter-spacing:.08em">Your area report · ${esc(i.area)}</p>
<h1 style="margin:0 0 12px;font-size:24px;line-height:32px">Hi ${esc(i.firstName)}, ${esc(story.split('.')[0]!.toLowerCase())}</h1>
<p style="margin:0 0 18px;font-size:15px;line-height:24px">${esc(story)}</p>
${typical ? `<p style="margin:0;font-size:13px;color:#5c5870">Typical sold price</p><p style="margin:0 0 16px;font-size:28px;font-weight:600">${esc(typical)} <span style="font-size:14px;color:#5c5870">${esc(pct(s.medianPriceChange))}</span></p>` : `<p style="color:#5c5870">Too few sales this month to show a typical price.</p>`}
<table role="presentation" width="100%" style="border-collapse:collapse">${tiles.map(([l, v, c]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #efebf8;font-size:14px;color:#5c5870">${esc(l)}</td><td style="padding:10px 0;border-bottom:1px solid #efebf8;font-size:16px;font-weight:600;text-align:right">${esc(v)} <span style="font-size:13px;font-weight:400;color:#5c5870">${esc(c)}</span></td></tr>`).join('')}</table>
<p style="margin:10px 0 0;font-size:12px;color:#5c5870">Last 30 days vs the 30 before. "Typical" means the middle price.</p>
<p style="margin:24px 0"><a href="${esc(i.portalUrl)}" style="display:inline-block;background:#d1006f;color:#fff;padding:14px 26px;border-radius:999px;text-decoration:none">See the full report</a></p>
<p style="margin:0;font-size:15px">Just reply with any questions.<br>${esc(i.agentName)}</p></div>
<p style="font-size:12px;line-height:19px;color:#5c5870;text-align:center;padding:16px">${esc(footer)}<br><a href="${esc(i.unsubscribeUrl)}" style="color:#6d3ff2">Unsubscribe</a> · <a href="${esc(i.prefsUrl)}" style="color:#6d3ff2">Change how often</a></p></div></body></html>`;
  return { subject, html, text };
}
