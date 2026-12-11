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
  valuationDate?: string;        // ISO date; not the send date
  monthLabel: string;            // e.g. "December"
}

export interface RenderedEmail { subject: string; html: string; text: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');

export function renderHomeReport(i: HomeReportInput): RenderedEmail {
  const change = !i.value || i.changePct === null || Math.abs(i.changePct) < 0.005 ? null
    : `${i.changePct > 0 ? 'up' : 'down'} ${(Math.abs(i.changePct) * 100).toFixed(1)}% since the previous estimate`;
  const subject = i.value
    ? `${i.firstName}, your home is worth about ${money(i.value.mid)}${change ? ` (${change.split(' since')[0]})` : ''}`
    : `${i.firstName}, your ${i.monthLabel} home report`;
  const valueText = i.value ? `${money(i.value.low)} – ${money(i.value.high)}` : null;
  const footer = `You're getting this from ${i.agentName}, REALTOR®, ${i.brokerageName}, ${i.mailingAddress}.`;

  const text = [
    `Hi ${i.firstName},`, '',
    valueText ? `${i.address} is likely worth ${valueText}${change ? `, ${change}` : ''}. ${i.value!.basis}${i.valuationDate ? ` Estimate dated ${i.valuationDate}.` : ''}` : `A reliable estimate is not available yet for ${i.address}.`,
    i.areaStory ? `\n${i.areaStory}` : '',
    `\nSee your full report: ${i.portalUrl}`,
    `\nQuestions? Just reply. It comes straight to me.\n${i.agentName}`,
    `\n--\n${footer}\nUnsubscribe: ${i.unsubscribeUrl}\nChange how often: ${i.prefsUrl}`,
    'This estimate is not an appraisal.',
  ].join('\n');

  const html = `<!doctype html><html lang="en-CA"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#eff4f0;font-family:Arial,sans-serif;color:#192820">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-top:3px solid #235d49"><tr><td style="padding:24px 20px">
<p style="margin:0 0 21px;font-size:14px;font-weight:700;color:#235d49">${esc(i.brokerageName)}</p>
<p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#235d49">${esc(i.monthLabel)} property update</p>
<h1 style="margin:0 0 8px;font:400 36px/1.08 Georgia,serif">Your home report.</h1>
<p style="margin:0 0 22px;font-size:15px;color:#53655c">${esc(i.address)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f6f1;border-top:2px solid #235d49"><tr><td style="padding:18px">
<p style="margin:0 0 6px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#235d49">Estimated market value</p>
${valueText ? `<p style="margin:0 0 5px;font-size:28px;line-height:1.2;font-weight:700">${esc(money(i.value!.mid))}</p>
<p style="margin:0;font-size:15px">Likely range: <strong>${esc(valueText)}</strong></p>
${change ? `<p style="margin:9px 0 0;font-size:14px;color:#235d49">${esc(change)}</p>` : ''}
<p style="margin:10px 0 0;font-size:13px;line-height:1.45;color:#53655c">${esc(i.value!.basis)}${i.valuationDate ? ` Estimate dated ${esc(i.valuationDate)}.` : ''}</p>` : `<p style="font-size:16px;margin:0">A reliable estimate is not available yet.</p>`}
</td></tr></table>
${i.areaStory ? `<p style="margin:16px 0 0;font-size:15px;line-height:24px">${esc(i.areaStory)}</p>` : ''}
<p style="margin:20px 0"><a href="${esc(i.portalUrl)}" style="display:inline-block;background:#235d49;color:#fff;padding:12px 18px;text-decoration:none;font-weight:700">Open my home report</a></p>
<p style="margin:0;font-size:14px;line-height:1.6">Questions? Reply to reach ${esc(i.agentName)}.</p>
</td></tr></table>
<p style="max-width:560px;font-size:12px;line-height:19px;color:#53655c;text-align:center;margin:16px 0">${esc(footer)}<br>
<a href="${esc(i.unsubscribeUrl)}" style="color:#235d49">Unsubscribe</a> · <a href="${esc(i.prefsUrl)}" style="color:#235d49">Report preferences</a><br>This estimate is not an appraisal.</p>
</td></tr></table></body></html>`;
  return { subject, html, text };
}
