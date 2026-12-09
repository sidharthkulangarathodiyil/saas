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
      HtmlBody: `<div style="font-family:Poppins,Arial,sans-serif;font-size:16px;color:#14121f"><p>${LINE[kind]}</p><p><a href="${url}" style="display:inline-block;background:#d1006f;color:#fff;padding:14px 24px;border-radius:14px;text-decoration:none">${SUBJECT[kind].replace(/ for Keyline| Keyline/, '')}</a></p><p style="color:#5c5870;font-size:13px">Keyline</p></div>`,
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
      HtmlBody: `<div style="font-family:Poppins,Arial,sans-serif;font-size:16px;color:#14121f"><p>${escapeHtml(line)}</p><p><a href="${url}" style="display:inline-block;background:#d1006f;color:#fff;padding:14px 24px;border-radius:14px;text-decoration:none">Join ${escapeHtml(orgName)}</a></p></div>`,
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
      HtmlBody: `<div style="font-family:Poppins,Arial,sans-serif;font-size:16px;color:#14121f"><p>${escapeHtml(line)}</p><p><a href="${url}" style="display:inline-block;background:#d1006f;color:#fff;padding:14px 24px;border-radius:14px;text-decoration:none">See my home</a></p></div>` }),
  }));
  if (!res.ok) throw new Error(`Postmark ${res.status}`);
}
