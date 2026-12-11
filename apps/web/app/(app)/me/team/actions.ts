'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { can } from '@keyline/core';
import { finishTeamInvites, reserveTeamInvites, withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { deliverInviteEmails, inviteEmailConfig } from '@/lib/invite-delivery';
import { InviteEmailInput, inviteEmailCandidates, type InviteResult } from '@/lib/team-invite-input';

const ROLE_LABEL = { assistant: 'an assistant', agent: 'an agent on the team', viewer: 'a viewer' } as const;
const Input = z.object({ email: InviteEmailInput, role: z.enum(['assistant', 'agent', 'viewer']) });
type InvitableRole = keyof typeof ROLE_LABEL;

export type InviteState = { result?: InviteResult; error?: string };
export type BulkState = { results?: InviteResult[]; error?: string };

async function sendInvites(
  actor: Awaited<ReturnType<typeof requireActor>>,
  emails: string[],
  role: InvitableRole,
  config: NonNullable<ReturnType<typeof inviteEmailConfig>>,
): Promise<InviteResult[]> {
  // Resolve the message copy before reserving any token, so a lookup failure doesn't block retries.
  const { inviter, team } = await withOrg(actor.orgId, async (tx) => {
    const r = await tx.query<{ full_name: string | null; name: string }>(
      'select u.full_name, o.name from users u, organizations o where u.id = $1 and o.id = $2', [actor.userId, actor.orgId]);
    return { inviter: r.rows[0]?.full_name ?? 'Your colleague', team: r.rows[0]?.name ?? 'their team' };
  });
  // Assistants and viewers work on the inviter's book; agents on a team get their own (and use a seat).
  const reservations = await reserveTeamInvites({
    orgId: actor.orgId, emails, role, createdBy: actor.userId,
    ...(role !== 'agent' ? { worksForUserId: actor.userId } : {}),
  });
  const reserved = reservations.filter((r) => r.outcome === 'reserved');
  const results = await deliverInviteEmails(
    reserved.map(({ email, id, token }) => ({ email, id, url: new URL(`/invite/${token}`, config.base).href })),
    { token: config.token, from: process.env.NOTIFY_EMAIL_FROM ?? 'Keyline <hello@notify.keyline.ca>', inviter, team, role: ROLE_LABEL[role] },
  );
  const deliveries = reserved.map((r, idx) => ({ ...r, ...results[idx]! }));
  let recorded = true;
  try {
    await finishTeamInvites(actor.orgId, deliveries);
  } catch {
    // Do not promise that the retry can proceed if we couldn't persist a definitive outcome.
    recorded = false;
    console.error('Could not record team invitation delivery outcomes.');
  }

  const sentByEmail = new Map(deliveries.map((r) => [r.email, recorded ? r.status : 'unknown'] as const));
  return reservations.map((r) => ({
    email: r.email,
    status: r.outcome === 'reserved' ? sentByEmail.get(r.email) ?? 'unknown' : r.outcome,
  }));
}

const UNCONFIGURED = 'Invite email is not set up. Nothing was sent.';
const COULD_NOT_COMPLETE = 'Could not confirm the invite request. Check the team list before trying again.';

export async function inviteTeammate(_prev: InviteState, form: FormData): Promise<InviteState> {
  const actor = await requireActor();
  if (!can(actor, 'team.invite')) return { error: "You can't invite people on this account." };
  const parsed = Input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: 'Check the email address and role.' };
  const config = inviteEmailConfig(process.env);
  if (!config) return { error: UNCONFIGURED };
  try {
    const [result] = await sendInvites(actor, [parsed.data.email], parsed.data.role, config);
    revalidatePath('/me/team');
    return { result };
  } catch {
    return { error: COULD_NOT_COMPLETE };
  }
}

/** Brokerage onboarding: a transactional invite for each valid, eligible address. */
export async function inviteMany(_prev: BulkState, form: FormData): Promise<BulkState> {
  const actor = await requireActor();
  if (!can(actor, 'team.invite') || !can(actor, 'brokerage.seats')) return { error: 'Only the broker of record can invite a whole team.' };
  const found = inviteEmailCandidates(String(form.get('emails') ?? ''));
  if (!found.length) return { error: 'Paste at least one email address.' };
  if (found.length > 500) return { error: 'Use up to 500 addresses at a time.' };
  const valid = found.filter((email) => InviteEmailInput.safeParse(email).success);
  if (!valid.length) return { results: found.map((email) => ({ email, status: 'invalid' })) };
  const config = inviteEmailConfig(process.env);
  if (!config) return { error: UNCONFIGURED };
  try {
    const results = await sendInvites(actor, valid, 'agent', config);
    const statusByEmail = new Map(results.map(({ email, status }) => [email, status]));
    revalidatePath('/me/team');
    return { results: found.map((email) => ({ email, status: statusByEmail.get(email) ?? 'invalid' })) };
  } catch {
    return { error: COULD_NOT_COMPLETE };
  }
}
