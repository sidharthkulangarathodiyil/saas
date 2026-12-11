'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { can } from '@keyline/core';
import { createInvite, withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { sendInviteEmail } from '@/lib/mail';

const ROLE_LABEL = { assistant: 'an assistant', agent: 'an agent on the team', viewer: 'a viewer' } as const;
const Input = z.object({ email: z.string().trim().email(), role: z.enum(['assistant', 'agent', 'viewer']) });

export type InviteState = { ok?: boolean; error?: string; sentTo?: string };

export async function inviteTeammate(_prev: InviteState, form: FormData): Promise<InviteState> {
  const actor = await requireActor();
  if (!can(actor, 'team.invite')) return { error: "You can't invite people on this account." };
  const parsed = Input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: 'Check the email address.' };
  const { email, role } = parsed.data;

  // Assistants and viewers work on the inviter's book; agents on a team get their own (and use a seat).
  const { token } = await createInvite({
    orgId: actor.orgId, email, role, createdBy: actor.userId,
    ...(role !== 'agent' ? { worksForUserId: actor.userId } : {}),
  });

  const { inviter, orgName } = await withOrg(actor.orgId, async (tx) => {
    const r = await tx.query<{ full_name: string | null; name: string }>(
      'select u.full_name, o.name from users u, organizations o where u.id = $1 and o.id = $2', [actor.userId, actor.orgId]);
    return { inviter: r.rows[0]?.full_name ?? 'Your colleague', orgName: r.rows[0]?.name ?? 'their team' };
  });

  await sendInviteEmail(email, inviter, orgName, ROLE_LABEL[role], `${process.env.APP_BASE_URL}/invite/${token}`);
  revalidatePath('/me/team');
  return { ok: true, sentTo: email };
}

export type BulkState = { ok?: boolean; error?: string; sent?: number; skipped?: string[] };

/**
 * Brokerage onboarding: paste a list (or a CSV column) of agent emails and invite them all as agents.
 * Up to 500 at once; duplicates and people already on the team are skipped; each gets their own invite link.
 */
export async function inviteMany(_prev: BulkState, form: FormData): Promise<BulkState> {
  const actor = await requireActor();
  if (!can(actor, 'team.invite') || !can(actor, 'brokerage.seats')) return { error: 'Only the broker of record can invite a whole team.' };
  const raw = String(form.get('emails') ?? '');
  const found = [...new Set((raw.match(/[^\s,;<>"']+@[^\s,;<>"']+\.[a-z]{2,}/gi) ?? []).map((e) => e.toLowerCase()))];
  if (!found.length) return { error: 'Paste at least one email address.' };
  if (found.length > 500) return { error: 'Up to 500 at a time, please.' };
  const { inviter, orgName, existing } = await withOrg(actor.orgId, async (tx) => {
    const r = await tx.query<{ full_name: string | null; name: string }>('select u.full_name, o.name from users u, organizations o where u.id = $1 and o.id = $2', [actor.userId, actor.orgId]);
    const ex = await tx.query<{ email: string }>(`select lower(u.email) as email from memberships m join users u on u.id = m.user_id where m.org_id = $1
                                                   union select lower(email::text) from invites where org_id = $1 and accepted_at is null and expires_at > now()`, [actor.orgId]);
    return { inviter: r.rows[0]?.full_name ?? 'Your broker', orgName: r.rows[0]?.name ?? 'your brokerage', existing: new Set(ex.rows.map((x) => x.email)) };
  });
  const skipped: string[] = []; let sent = 0;
  for (const email of found) {
    if (existing.has(email)) { skipped.push(email); continue; }
    const { token } = await createInvite({ orgId: actor.orgId, email, role: 'agent', createdBy: actor.userId });
    await sendInviteEmail(email, inviter, orgName, ROLE_LABEL.agent, `${process.env.APP_BASE_URL}/invite/${token}`);
    sent++;
  }
  revalidatePath('/me/team');
  return { ok: true, sent, skipped };
}
