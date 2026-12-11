/** Transport only. The worker must verify ownership, recipient, and SMS consent before calling. */
export interface SmsReportConfig {
  accountSid: string;
  authToken: string;
  messagingServiceSid: string;
  portalUrl: string;
}

export type ReportSmsOutcome =
  | { status: 'accepted'; providerMessageId: string }
  | { status: 'retryable'; reason: 'rate_limited'; retryAfterSeconds?: number }
  | { status: 'rejected'; reason: 'invalid_recipient' | 'provider_rejected' }
  | { status: 'unknown'; reason: 'network_or_timeout' | 'ambiguous_provider_response' | 'invalid_provider_receipt' };

const ACCOUNT_SID = /^AC[0-9a-f]{32}$/i;
const SERVICE_SID = /^MG[0-9a-f]{32}$/i;
const MESSAGE_SID = /^(SM|MM)[0-9a-f]{32}$/i;
const E164 = /^\+[1-9]\d{7,14}$/;

export function smsReportConfig(env: NodeJS.ProcessEnv = process.env): SmsReportConfig | null {
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = env.SMS_PROVIDER_API_KEY?.trim();
  const messagingServiceSid = env.TWILIO_MESSAGING_SERVICE_SID?.trim();
  if (!accountSid || !ACCOUNT_SID.test(accountSid) || !authToken || !messagingServiceSid || !SERVICE_SID.test(messagingServiceSid)) return null;
  try {
    const base = new URL(env.APP_BASE_URL ?? '');
    if (base.protocol !== 'https:' || base.username || base.password) return null;
    return { accountSid, authToken, messagingServiceSid, portalUrl: new URL('/home', base.origin).href };
  } catch {
    return null;
  }
}

function retryAfterSeconds(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = /^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1_000);
  return Number.isFinite(seconds) ? Math.max(1, Math.min(86_400, seconds)) : undefined;
}

/** Never retries or falls back. An ambiguous outcome must not result in an automatic resend. */
export async function sendReportSms(config: SmsReportConfig, to: string, request: typeof fetch = fetch): Promise<ReportSmsOutcome> {
  if (!E164.test(to)) return { status: 'rejected', reason: 'invalid_recipient' };
  let response: Response;
  try {
    response = await request(`https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64')}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        To: to,
        MessagingServiceSid: config.messagingServiceSid,
        Body: `Keyline: Your home report is ready. Sign in: ${config.portalUrl} Reply STOP to opt out.`,
      }),
    });
  } catch {
    return { status: 'unknown', reason: 'network_or_timeout' };
  }

  if (!response.ok) {
    // Do not log or persist provider errors: the response can contain the recipient's number.
    void response.body?.cancel().catch(() => {});
    if (response.status === 429) {
      const after = retryAfterSeconds(response.headers.get('Retry-After'));
      return { status: 'retryable', reason: 'rate_limited', ...(after === undefined ? {} : { retryAfterSeconds: after }) };
    }
    if (response.status >= 400 && response.status < 500 && response.status !== 408) return { status: 'rejected', reason: 'provider_rejected' };
    return { status: 'unknown', reason: 'ambiguous_provider_response' };
  }

  const receipt = (await response.json().catch(() => null)) as { sid?: unknown; status?: unknown } | null;
  if (receipt?.status === 'failed' || receipt?.status === 'undelivered' || receipt?.status === 'canceled') {
    return { status: 'rejected', reason: 'provider_rejected' };
  }
  if (typeof receipt?.sid !== 'string' || !MESSAGE_SID.test(receipt.sid)) return { status: 'unknown', reason: 'invalid_provider_receipt' };
  return { status: 'accepted', providerMessageId: receipt.sid };
}
