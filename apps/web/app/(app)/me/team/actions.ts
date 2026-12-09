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
