import { trackApi } from '@keyline/db';
import type pg from 'pg';

export type ReportDeliveryOutcome =
  | { status: 'accepted'; providerMessageId: string }
  | { status: 'retryable'; reason: string; retryAfterSeconds?: number }
  | { status: 'rejected' | 'unknown'; reason: string };

export async function sendReportEmail(db: pg.Pool, token: string, input: {
  reportId: string; agentName: string; agentEmail: string; to: string; subject: string; html: string; text: string; unsubUrl: string;
}, request: typeof fetch = fetch): Promise<ReportDeliveryOutcome> {
  try {
    const res = await trackApi('postmark', 'report.send', 1, () => request('https://api.postmarkapp.com/email', {
      method: 'POST', signal: AbortSignal.timeout(20_000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': token },
      body: JSON.stringify({
        From: `"${input.agentName.replace(/["\\\r\n<>]/g,'')}" <${process.env.REPORT_EMAIL_FROM_LOCAL ?? 'reports'}@${process.env.REPORT_EMAIL_DOMAIN ?? 'mail.keyline.ca'}>`,
        ReplyTo: input.agentEmail, To: input.to, Subject: input.subject, HtmlBody: input.html, TextBody: input.text, Metadata: { keylineReportId: input.reportId },
        MessageStream: process.env.REPORT_EMAIL_STREAM ?? 'broadcast', TrackOpens: true, TrackLinks: 'HtmlOnly',
        Headers: [{ Name: 'List-Unsubscribe', Value: `<${input.unsubUrl}>` }, { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }],
      }),
    }).then((response) => { if(response.status >= 500) throw new Error('uncertain provider response'); return response; }), db);
    if (res.status === 429) {
      const wait = Number(res.headers.get('Retry-After'));
      return { status:'retryable', reason:'email_rate_limit', ...(Number.isFinite(wait) && wait > 0 ? {retryAfterSeconds:wait} : {}) };
    }
    if ([400,401,403,404,413,415,422].includes(res.status)) return { status:'rejected', reason:`email_rejected_${res.status}` };
    if (!res.ok) return { status:'unknown', reason:'email_response_uncertain' };
    const r = await res.json().catch(()=>null) as { MessageID?: unknown; ErrorCode?: number } | null;
    if (r && r.ErrorCode===0 && typeof r.MessageID==='string' && /^[0-9a-f-]{36}$/i.test(r.MessageID)) return {status:'accepted',providerMessageId:r.MessageID};
    return {status:'unknown',reason:'email_missing_receipt'};
  } catch {
    return {status:'unknown',reason:'email_transport_uncertain'};
  }
}
