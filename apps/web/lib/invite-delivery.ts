export type InviteEmail = { email: string; id: string; url: string };
export type InviteEmailResult =
  | { status: 'sent'; messageId: string }
  | { status: 'failed' | 'unknown'; messageId?: never };

type DeliveryOptions = { token: string; from: string; inviter: string; team: string; role: string };
const REJECTED_HTTP = new Set([400, 401, 403, 404, 405, 413, 415, 422, 429]);
// Provider/server errors (e.g. 100, 101) leave acceptance unconfirmed, even within a 200 batch response.
const REJECTED_CODES = new Set([10, 11, 14, 300, 400, 401, 402, 403, 405, 406, 409, 410, 411, 412, 413, 422, 1235]);
const PROVIDER_TEST_TOKEN = 'POSTMARK_API_TEST';

export function inviteEmailConfig(env: Record<string, string | undefined>): { token: string; base: URL } | null {
  const token = env.EMAIL_PROVIDER_API_KEY?.trim();
  if (!token || token === PROVIDER_TEST_TOKEN || !env.APP_BASE_URL) return null;
  try {
    const base = new URL(env.APP_BASE_URL);
    return ['http:', 'https:'].includes(base.protocol) && !base.username && !base.password ? { token, base } : null;
  } catch { return null; }
}

export async function deliverInviteEmails(
  recipients: InviteEmail[],
  options: DeliveryOptions,
  request: typeof fetch = fetch,
): Promise<InviteEmailResult[]> {
  const all = (status: 'failed' | 'unknown'): InviteEmailResult[] => recipients.map(() => ({ status }));
  if (!recipients.length) return [];
  if (!options.token || options.token === PROVIDER_TEST_TOKEN || recipients.length > 500) return all('failed');

  const subject = `${options.inviter} invited you to Keyline`.replace(/[\r\n]+/g, ' ');
  const line = `${options.inviter} added you to ${options.team} on Keyline as ${options.role}. The link works for 7 days.`;
  try {
    // Use the transactional batch endpoint rather than the broadcast endpoint.
    const res = await request('https://api.postmarkapp.com/email/batch', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': options.token },
      body: JSON.stringify(recipients.map(({ email, url, id }) => ({
        From: options.from, To: email, Subject: subject, MessageStream: 'outbound', Tag: 'team-invite',
        Metadata: { invite_id: id },
        TextBody: `${line}\n\n${url}`,
        HtmlBody: `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;color:#030712"><p>${escapeHtml(line)}</p><p><a href="${escapeHtml(url)}" style="display:inline-block;background:#030712;color:#fff;padding:14px 24px;border-radius:8px;text-decoration:none">Join ${escapeHtml(options.team)}</a></p></div>`,
      }))),
    });
    if (!res.ok) return all(REJECTED_HTTP.has(res.status) ? 'failed' : 'unknown');
    const results: unknown = await res.json();
    if (!Array.isArray(results) || results.length !== recipients.length) return all('unknown');
    return recipients.map(({ email }, idx): InviteEmailResult => {
      const result = results[idx];
      if (!result || typeof result !== 'object'
          || (typeof result.To === 'string' && result.To.toLowerCase() !== email.toLowerCase())) return { status: 'unknown' };
      if (result.ErrorCode === 0 && typeof result.To === 'string'
          && typeof result.MessageID === 'string' && /^[\da-f-]{36}$/i.test(result.MessageID)) {
        return { status: 'sent', messageId: result.MessageID };
      }
      if (REJECTED_CODES.has(result.ErrorCode)) return { status: 'failed' };
      return { status: 'unknown' };
    });
  } catch {
    // A timeout or unavailable response does not prove the provider didn't accept the messages.
    return all('unknown');
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
