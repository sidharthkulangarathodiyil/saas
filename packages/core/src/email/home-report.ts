/**
 * The monthly home report email. Every message carries what CASL requires: who it's from,
 * a mailing address, and a working unsubscribe. Values are always shown as a range with their basis.
 */
export interface HomeReportInput {
  firstName: string;
  agentName: string; brokerageName: string; mailingAddress: string; agentEmail: string;
  address: string;
  value: { low: number; mid: number; high: number; basis: string } | null;
  changePct: number | null;      // vs last report
  areaStory: string | null;
  portalUrl: string; unsubscribeUrl: string; prefsUrl: string;
  monthLabel: string;            // e.g. "December"
}

export interface RenderedEmail { subject: string; html: string; text: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');

export function renderHomeReport(i: HomeReportInput): RenderedEmail {
  const change = i.changePct === null || Math.abs(i.changePct) < 0.005 ? null
    : `${i.changePct > 0 ? 'up' : 'down'} ${(Math.abs(i.changePct) * 100).toFixed(1)}% since last month`;
  const subject = i.value
    ? `${i.firstName}, your home is worth about ${money(i.value.mid)}${change ? ` (${change.split(' since')[0]})` : ''}`
    : `${i.firstName}, your ${i.monthLabel} home report`;
  const valueText = i.value ? `${money(i.value.low)} – ${money(i.value.high)}` : null;
  const footer = `You're getting this from ${i.agentName}, REALTOR®, ${i.brokerageName}, ${i.mailingAddress}.`;

  const text = [
    `Hi ${i.firstName},`, '',
    valueText ? `${i.address} is likely worth ${valueText}${change ? `, ${change}` : ''}. ${i.value!.basis}` : `Your ${i.monthLabel} report for ${i.address} is ready.`,
    i.areaStory ? `\n${i.areaStory}` : '',
    `\nSee your full report: ${i.portalUrl}`,
    `\nQuestions? Just reply. It comes straight to me.\n${i.agentName}`,
    `\n--\n${footer}\nUnsubscribe: ${i.unsubscribeUrl}\nChange how often: ${i.prefsUrl}`,
    'This estimate is not an appraisal.',
  ].join('\n');

  const html = `<!doctype html><html><body style="margin:0;background:#f7f5fc;font-family:Poppins,Arial,sans-serif;color:#14121f">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#fff;border-radius:24px;padding:32px;border:1px solid #e6e1f0">
<p style="margin:0 0 6px;font-size:13px;color:#5c5870;text-transform:uppercase;letter-spacing:.08em">Your ${esc(i.monthLabel)} home report</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:32px">Hi ${esc(i.firstName)}, here's ${esc(i.address)}</h1>
${valueText ? `<p style="margin:0;font-size:13px;color:#5c5870">Likely worth</p>
<p style="margin:0;font-size:30px;font-weight:600">${esc(valueText)}</p>
${change ? `<p style="margin:4px 0 0;font-size:14px;color:${i.changePct! > 0 ? '#0b5e41' : '#a3122e'}">${esc(change)}</p>` : ''}
<p style="margin:8px 0 0;font-size:13px;color:#5c5870">${esc(i.value!.basis)}</p>` : `<p style="font-size:16px">Your report is ready.</p>`}
${i.areaStory ? `<p style="margin:20px 0 0;font-size:15px;line-height:24px">${esc(i.areaStory)}</p>` : ''}
<p style="margin:24px 0"><a href="${esc(i.portalUrl)}" style="display:inline-block;background:#d1006f;color:#fff;padding:14px 26px;border-radius:999px;text-decoration:none;font-weight:500">See my full report</a></p>
<p style="margin:0;font-size:15px">Questions? Just reply. It comes straight to me.<br>${esc(i.agentName)}</p>
</div>
<p style="font-size:12px;line-height:19px;color:#5c5870;text-align:center;padding:16px">${esc(footer)}<br>
<a href="${esc(i.unsubscribeUrl)}" style="color:#6d3ff2">Unsubscribe</a> · <a href="${esc(i.prefsUrl)}" style="color:#6d3ff2">Change how often</a><br>This estimate is not an appraisal.</p>
</div></body></html>`;
  return { subject, html, text };
}
