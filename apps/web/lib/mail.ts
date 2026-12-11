import { trackApi } from '@keyline/db';
/**
 * Sign-in emails go through Postmark's transactional stream on auth.keyline.ca,
 * separate from report email, so a reputation problem with reports can never block sign-in.
 */
type Kind = 'verify' | 'reset' | 'magic';

const SUBJECT: Record<Kind, string> = {
  verify: 'Confirm your email for Keyline',
  reset: 'Reset your Keyline password',
  magic: 'Your Keyline sign-in link',
};
const LINE: Record<Kind, string> = {
  verify: 'Tap the button to confirm your email.',
  reset: 'Tap the button to choose a new password. If you didn’t ask for this, you can ignore this email.',
  magic: 'Tap the button to sign in. The link works once and expires in 15 minutes.',
};

export async function sendAuthEmail(to: string, kind: Kind, url: string): Promise<void> {
  const token = process.env.EMAIL_PROVIDER_API_KEY;
  if (!token) {
    // Development: print the link instead of sending.
    console.warn(`[auth email:${kind}] ${to} → ${url}`);
    return;
  }
  const res = await trackApi('postmark', 'transactional.send', 1, () => fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': token },
    body: JSON.stringify({
      From: process.env.AUTH_EMAIL_FROM ?? 'Keyline <signin@auth.keyline.ca>',
      To: to,
      Subject: SUBJECT[kind],
      MessageStream: 'outbound',
      TextBody: `${LINE[kind]}\n\n${url}\n\nKeyline`,
      HtmlBody: `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;color:#030712"><p>${LINE[kind]}</p><p><a href="${url}" style="display:inline-block;background:#030712;color:#fff;padding:14px 24px;border-radius:8px;text-decoration:none">${SUBJECT[kind].replace(/ for Keyline| Keyline/, '')}</a></p><p style="color:#4b5563;font-size:13px">Keyline</p></div>`,
    }),
  }));
  if (!res.ok) throw new Error(`Postmark ${res.status}: ${await res.text()}`);
}

/** Team/brokerage invite. Sent from the notifications stream, not the report stream. */
export async function sendInviteEmail(to: string, inviterName: string, orgName: string, roleLabel: string, url: string): Promise<void> {
  const token = process.env.EMAIL_PROVIDER_API_KEY;
  const subject = `${inviterName} invited you to Keyline`;
  const line = `${inviterName} added you to ${orgName} on Keyline as ${roleLabel}. The link works for 7 days.`;
  if (!token) { console.warn(`[invite] ${to} → ${url}`); return; }
  const res = await trackApi('postmark', 'transactional.send', 1, () => fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': token },
    body: JSON.stringify({
      From: process.env.NOTIFY_EMAIL_FROM ?? 'Keyline <hello@notify.keyline.ca>', To: to, Subject: subject, MessageStream: 'outbound',
      TextBody: `${line}\n\n${url}`,
      HtmlBody: `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;color:#030712"><p>${escapeHtml(line)}</p><p><a href="${url}" style="display:inline-block;background:#030712;color:#fff;padding:14px 24px;border-radius:8px;text-decoration:none">Join ${escapeHtml(orgName)}</a></p></div>`,
    }),
  }));
  if (!res.ok) throw new Error(`Postmark ${res.status}: ${await res.text()}`);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

export async function sendApprovedEmail(to: string, agentName: string, url: string): Promise<void> {
  const token = process.env.EMAIL_PROVIDER_API_KEY;
  if (!token) { console.warn(`[approved] ${to} → ${url}`); return; }
  const line = `${agentName} approved your account. Your home report is ready.`;
  const res = await trackApi('postmark', 'transactional.send', 1, () => fetch('https://api.postmarkapp.com/email', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': token },
    body: JSON.stringify({ From: process.env.NOTIFY_EMAIL_FROM ?? 'Keyline <hello@notify.keyline.ca>', To: to, Subject: "You're approved: your home report is ready",
      MessageStream: 'outbound', TextBody: `${line}\n\n${url}`,
      HtmlBody: `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;color:#030712"><p>${escapeHtml(line)}</p><p><a href="${url}" style="display:inline-block;background:#030712;color:#fff;padding:14px 24px;border-radius:8px;text-decoration:none">See my home</a></p></div>` }),
  }));
  if (!res.ok) throw new Error(`Postmark ${res.status}`);
}

/**
 * One-to-one email from an agent (a reply, a check-in). Same sender domain and stream as reports, with the agent's
 * name, their email as Reply-To, CASL sender identification and a one-click unsubscribe.
 * Returns 'not_configured' when Postmark isn't set up, so the caller can tell the agent honestly.
 */
export async function sendAgentEmail(m: { to: string; agentName: string; agentEmail: string; subject: string; text: string; footer: string; unsubUrl: string }): Promise<'sent' | 'not_configured'> {
  const token = process.env.EMAIL_PROVIDER_API_KEY;
  if (!token) { console.warn(`[agent email] ${m.to}: ${m.subject}`); return 'not_configured'; }
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const text = `${m.text}\n\n--\n${m.footer}\nUnsubscribe: ${m.unsubUrl}`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;font-size:16px;line-height:1.55;color:#030712">${esc(m.text).replace(/\n/g, '<br>')}`
    + `<p style="margin-top:28px;color:#4b5563;font-size:13px">${esc(m.footer).replace(/\n/g, '<br>')}<br><a href="${m.unsubUrl}" style="color:#4b5563">Unsubscribe</a></p></div>`;
  const res = await trackApi('postmark', 'agent.send', 1, () => fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Postmark-Server-Token': token },
    body: JSON.stringify({
      From: `"${m.agentName.replace(/["\\\r\n<>]/g, '')}" <${process.env.REPORT_EMAIL_FROM_LOCAL ?? 'reports'}@${process.env.REPORT_EMAIL_DOMAIN ?? 'mail.keyline.ca'}>`,
      ReplyTo: m.agentEmail, To: m.to, Subject: m.subject, TextBody: text, HtmlBody: html,
      MessageStream: process.env.REPORT_EMAIL_STREAM ?? 'broadcast',
      Headers: [{ Name: 'List-Unsubscribe', Value: `<${m.unsubUrl}>` }, { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' }],
    }),
  }));
  if (!res.ok) throw new Error(`Postmark ${res.status}: ${await res.text()}`);
  return 'sent';
}
