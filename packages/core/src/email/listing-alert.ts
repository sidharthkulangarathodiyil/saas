/** New-listing alert for a saved search. Lists up to 10 homes; same CASL footer. */
import type { RenderedEmail } from './home-report.js';

export interface AlertHome { url: string; price: number; address: string; facts: string; priceCut?: boolean }
export interface ListingAlertInput {
  firstName: string; area: string; homes: AlertHome[]; moreUrl: string;
  agentName: string; brokerageName: string; mailingAddress: string; unsubscribeUrl: string; prefsUrl: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');

export function renderListingAlert(i: ListingAlertInput): RenderedEmail {
  const shown = i.homes.slice(0, 10), n = i.homes.length;
  const subject = `${n} new ${n === 1 ? 'home' : 'homes'} in ${i.area}`;
  const footer = `You're getting this because you saved a search with ${i.agentName}, REALTOR®, ${i.brokerageName}, ${i.mailingAddress}.`;
  const text = [`Hi ${i.firstName},`, '', `${subject}:`, ...shown.map((h) => `${money(h.price)}${h.priceCut ? ' (price cut)' : ''} · ${h.address} · ${h.facts}\n${h.url}`),
    n > 10 ? `\nSee all ${n}: ${i.moreUrl}` : '', `\n--\n${footer}\nUnsubscribe: ${i.unsubscribeUrl}\nChange how often: ${i.prefsUrl}`].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f7f5fc;font-family:Poppins,Arial,sans-serif;color:#14121f"><div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#fff;border-radius:24px;padding:28px;border:1px solid #e6e1f0"><h1 style="margin:0 0 14px;font-size:22px">Hi ${esc(i.firstName)}, ${esc(subject.toLowerCase())}</h1>
${shown.map((h) => `<a href="${esc(h.url)}" style="display:block;padding:12px 0;border-bottom:1px solid #efebf8;color:#14121f;text-decoration:none"><strong style="font-size:17px">${esc(money(h.price))}</strong>${h.priceCut ? ' <span style="font-size:12px;color:#a3122e;font-weight:600">PRICE CUT</span>' : ''}<br><span style="font-size:14px;color:#5c5870">${esc(h.address)} · ${esc(h.facts)}</span></a>`).join('')}
${n > 10 ? `<p><a href="${esc(i.moreUrl)}" style="color:#6d3ff2">See all ${n}</a></p>` : ''}</div>
<p style="font-size:12px;line-height:19px;color:#5c5870;text-align:center;padding:16px">${esc(footer)}<br><a href="${esc(i.unsubscribeUrl)}" style="color:#6d3ff2">Unsubscribe</a> · <a href="${esc(i.prefsUrl)}" style="color:#6d3ff2">Change how often</a></p></div></body></html>`;
  return { subject, html, text };
}

/** Is a saved search due? instant: every run; daily: 20h+ since last; weekly: 6.5 days+. */
export function alertDue(frequency: 'instant' | 'daily' | 'weekly', lastAlertAt: Date | null, now: Date): boolean {
  if (!lastAlertAt || frequency === 'instant') return true;
  const h = (now.getTime() - lastAlertAt.getTime()) / 3600_000;
  return frequency === 'daily' ? h >= 20 : h >= 156;
}
