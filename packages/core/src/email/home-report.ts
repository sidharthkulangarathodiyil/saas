/**
 * The monthly home report email. Every message carries what CASL requires: who it's from,
 * a mailing address, and a working unsubscribe. Values are always shown as a range with their basis.
 * Email-safe HTML: tables and inline styles only (Gmail, Outlook, Apple Mail), 600px wide, dark text on light.
 * Branding: the agent's colour, photo and sign-off. Optional sections appear only when we hold the numbers.
 */
export interface HomeReportInput {
  firstName: string;
  agentName: string; brokerageName: string; mailingAddress: string; agentEmail: string;
  address: string;
  value: { low: number; mid: number; high: number; basis: string } | null;
  valuationDate?: string;         // ISO as-of date of the estimate
  changePct: number | null;      // vs last report
  areaStory: string | null;
  portalUrl: string; unsubscribeUrl: string; prefsUrl: string;
  monthLabel: string;            // e.g. "December"
  // Optional, richer report (all shown only when present)
  brandColor?: string | null;    // #rrggbb
  agentPhotoUrl?: string | null;
  agentPhone?: string | null;
  signOff?: string | null;       // e.g. "Talk soon,"
  purchase?: { price: number; year: number } | null;
  equityMid?: number | null;
  nearbySold?: { address: string; price: number; date: string }[];
  insights?: string[];
  keyDate?: string | null;       // e.g. "Happy 8-year home anniversary this month!"
}

export interface RenderedEmail { subject: string; html: string; text: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');
const k = (n: number) => '$' + Math.round(n / 1000).toLocaleString('en-CA') + 'K';
const safeColor = (c?: string | null) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : '#d1006f');
const safeUrl = (u?: string | null) => (u && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null);
const shortDate = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function renderHomeReport(i: HomeReportInput): RenderedEmail {
  const brand = safeColor(i.brandColor), photo = safeUrl(i.agentPhotoUrl);
  const change = i.changePct === null || Math.abs(i.changePct) < 0.005 ? null
    : `${i.changePct > 0 ? 'up' : 'down'} ${(Math.abs(i.changePct) * 100).toFixed(1)}% since last month`;
  const subject = i.value
    ? `${i.firstName}, your home is worth about ${money(i.value.mid)}${change ? ` (${change.split(' since')[0]})` : ''}`
    : `${i.firstName}, your ${i.monthLabel} home report`;
  const estimateDate = i.valuationDate && /^\d{4}-\d{2}-\d{2}$/.test(i.valuationDate) ? ` Estimate dated ${i.valuationDate}.` : '';
  const valueText = i.value ? `${money(i.value.low)} – ${money(i.value.high)}` : null;
  const gain = i.value && i.purchase ? i.value.mid - i.purchase.price : null;
  const footer = `You're getting this from ${i.agentName}, REALTOR®, ${i.brokerageName}, ${i.mailingAddress}.`;
  const sold = (i.nearbySold ?? []).slice(0, 3), insights = (i.insights ?? []).slice(0, 3);

  const text = [
    `Hi ${i.firstName},`, '',
    i.keyDate ? `${i.keyDate}\n` : '',
    valueText ? `${i.address} is likely worth ${valueText}${change ? `, ${change}` : ''}. ${i.value!.basis}${estimateDate}` : `Your ${i.monthLabel} report for ${i.address} is ready.`,
    gain != null && i.purchase ? `That's ${gain >= 0 ? 'up' : 'down'} about ${k(Math.abs(gain))} since you bought in ${i.purchase.year}.` : '',
    i.equityMid ? `You probably own about ${k(i.equityMid)} of it outright.` : '',
    sold.length ? `\nSold nearby:\n${sold.map((s) => `- ${s.address}: ${money(s.price)} (${shortDate(s.date)})`).join('\n')}` : '',
    insights.length ? `\n${insights.map((x) => `- ${x}`).join('\n')}` : '',
    i.areaStory ? `\n${i.areaStory}` : '',
    `\nSee your full report: ${i.portalUrl}`,
    `\nQuestions? Just reply. It comes straight to me.\n${i.signOff ?? ''}\n${i.agentName}${i.agentPhone ? ` · ${i.agentPhone}` : ''}`,
    `\n--\n${footer}\nUnsubscribe: ${i.unsubscribeUrl}\nChange how often: ${i.prefsUrl}`,
    'This estimate is not an appraisal.',
  ].filter((l) => l !== '').join('\n');

  const stat = (label: string, value: string, sub?: string) =>
    `<td style="padding:14px 16px;background:#f7f6fa;border-radius:14px;vertical-align:top"><p style="margin:0;font-size:12px;color:#6b6780">${esc(label)}</p><p style="margin:2px 0 0;font-size:20px;font-weight:600;color:#14121f">${esc(value)}</p>${sub ? `<p style="margin:2px 0 0;font-size:12px;color:#6b6780">${esc(sub)}</p>` : ''}</td>`;

  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;background:#f4f2f8;font-family:Inter,Poppins,Arial,sans-serif;color:#14121f">
<div style="display:none;max-height:0;overflow:hidden">${esc(valueText ? `Likely worth ${valueText}` : `Your ${i.monthLabel} home report`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2f8"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
<tr><td style="background:${brand};border-radius:24px 24px 0 0;padding:28px 32px">
  <p style="margin:0;font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:rgba(255,255,255,.8)">Your ${esc(i.monthLabel)} home report</p>
  <h1 style="margin:8px 0 0;font-size:24px;line-height:31px;color:#fff;font-weight:600">${esc(i.address)}</h1>
</td></tr>
<tr><td style="background:#fff;padding:28px 32px">
  <p style="margin:0 0 16px;font-size:16px">Hi ${esc(i.firstName)},</p>
  ${i.keyDate ? `<p style="margin:0 0 18px;padding:12px 16px;background:#fff6ec;border-radius:12px;font-size:15px">${esc(i.keyDate)}</p>` : ''}
  ${valueText ? `<p style="margin:0;font-size:13px;color:#6b6780">Likely worth today</p>
  <p style="margin:2px 0 0;font-size:34px;line-height:40px;font-weight:700;color:#14121f">${esc(money(i.value!.mid))}</p>
  <p style="margin:4px 0 0;font-size:14px;color:#6b6780">Range ${esc(valueText)}${change ? ` · <span style="color:${i.changePct! > 0 ? '#0b7a50' : '#a3122e'}">${esc(change)}</span>` : ''}</p>
  <p style="margin:6px 0 0;font-size:12px;color:#8a869a">${esc(i.value!.basis + estimateDate)}</p>` : `<p style="font-size:16px">Your report is ready.</p>`}
  ${gain != null || i.equityMid ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="8" style="margin:18px -8px 0"><tr>
    ${gain != null && i.purchase ? stat(`Since you bought (${i.purchase.year})`, `${gain >= 0 ? '+' : '−'}${k(Math.abs(gain))}`, `Bought for ${k(i.purchase.price)}`) : ''}
    ${i.equityMid ? stat('You probably own', k(i.equityMid), 'An estimate, not an appraisal') : ''}
  </tr></table>` : ''}
  ${insights.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px">${insights.map((x) => `<tr><td style="padding:6px 0;font-size:15px;line-height:22px"><span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${brand};margin-right:10px"></span>${esc(x)}</td></tr>`).join('')}</table>` : ''}
  ${sold.length ? `<p style="margin:22px 0 8px;font-size:15px;font-weight:600">Sold near you</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${sold.map((s) => `<tr><td style="padding:10px 0;border-top:1px solid #eeecf3;font-size:14px">${esc(s.address)}<br><span style="color:#8a869a;font-size:12px">${esc(shortDate(s.date))}</span></td><td align="right" style="padding:10px 0;border-top:1px solid #eeecf3;font-size:15px;font-weight:600">${esc(money(s.price))}</td></tr>`).join('')}</table>` : ''}
  ${i.areaStory ? `<p style="margin:20px 0 0;font-size:15px;line-height:24px">${esc(i.areaStory)}</p>` : ''}
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px"><tr><td style="background:${brand};border-radius:999px"><a href="${esc(i.portalUrl)}" style="display:inline-block;padding:14px 28px;color:#fff;text-decoration:none;font-weight:600;font-size:15px">See my full report</a></td></tr></table>
</td></tr>
<tr><td style="background:#fff;border-radius:0 0 24px 24px;padding:0 32px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0" style="border-top:1px solid #eeecf3;padding-top:18px;width:100%"><tr>
    ${photo ? `<td width="56" style="padding-top:18px;vertical-align:top"><img src="${esc(photo)}" width="48" height="48" alt="" style="border-radius:24px;display:block"></td>` : ''}
    <td style="padding-top:18px;font-size:15px;line-height:22px">Questions? Just reply. It comes straight to me.<br>${i.signOff ? `${esc(i.signOff)}<br>` : ''}<strong>${esc(i.agentName)}</strong><br><span style="color:#6b6780;font-size:13px">${esc(i.brokerageName)}${i.agentPhone ? ` · ${esc(i.agentPhone)}` : ''}</span></td>
  </tr></table>
</td></tr>
<tr><td style="font-size:12px;line-height:19px;color:#6b6780;text-align:center;padding:18px">${esc(footer)}<br>
<a href="${esc(i.unsubscribeUrl)}" style="color:#6b6780">Unsubscribe</a> · <a href="${esc(i.prefsUrl)}" style="color:#6b6780">Change how often</a><br>This estimate is not an appraisal.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}
