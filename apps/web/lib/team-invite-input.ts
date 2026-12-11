import { z } from 'zod';

export const InviteEmailInput = z.string().trim().max(254).email().transform((email) => email.toLowerCase());

/** Extract address-like cells from pasted lists, CSV, and "Name <email>" input. */
export function inviteEmailCandidates(text: string): string[] {
  return [...new Set((text.match(/[^\s,;<>"]+@[^\s,;<>"]*/g) ?? []).map((email) => email.toLowerCase()))];
}

export type InviteStatus = 'sent' | 'member' | 'already_invited' | 'failed' | 'unknown' | 'invalid';
export type InviteResult = { email: string; status: InviteStatus };

export const INVITE_STATUS_TEXT: Record<InviteStatus, string> = {
  sent: 'Invite sent',
  member: 'Already on your team',
  already_invited: 'Already invited',
  failed: 'Not sent · can retry',
  unknown: 'Send not confirmed · not retried',
  invalid: 'Invalid email address',
};
