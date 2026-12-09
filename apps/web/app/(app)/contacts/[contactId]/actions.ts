'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { can } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

const Input = z.object({
  contactId: z.string().uuid(),
  outcome: z.enum(['great', 'later', 'no_answer', 'not_interested']),
  body: z.string().max(4000).optional().default(''),
  followUpDays: z.coerce.number().int().min(0).max(365).optional(),
});

export type AfterCallState = { ok?: boolean; error?: string };

export async function saveAfterCall(_p: AfterCallState, form: FormData): Promise<AfterCallState> {
  const actor = await requireActor();
  const v = Input.safeParse(Object.fromEntries(form));
  if (!v.success) return { error: 'Pick how it went.' };
  const { contactId, outcome, body, followUpDays } = v.data;
  return withOrg(actor.orgId, async (tx) => {
    const owner = await tx.query<{ assigned_user_id: string | null }>('select assigned_user_id from contacts where id = $1', [contactId]);
    const ownerId = owner.rows[0]?.assigned_user_id;
    if (!ownerId || !can(actor, 'people.write', { orgId: actor.orgId, ownerUserId: ownerId })) return { error: "You can't update this person." };
    const follow = followUpDays ? new Date(Date.now() + followUpDays * 86400_000).toISOString().slice(0, 10) : null;
    await tx.query(
      `insert into contact_notes (org_id, contact_id, user_id, kind, outcome, body, follow_up_on) values ($1,$2,$3,'call',$4,$5,$6)`,
      [actor.orgId, contactId, actor.userId, outcome, body || null, follow]);
    if (outcome === 'not_interested') {
      // Asked not to be called: internal do-not-call list, honoured right away (law allows up to 14 days).
      await tx.query(
        `insert into call_permissions (contact_id, org_id, on_internal_dnc, computed_status) values ($1,$2,true,'blocked')
         on conflict (contact_id) do update set on_internal_dnc = true, computed_status = 'blocked', updated_at = now()`,
        [contactId, actor.orgId]);
    }
    await tx.query(
      `update call_tasks set outcome = $3, completed_at = now() where contact_id = $1 and user_id = $2 and for_date = current_date`,
      [contactId, actor.userId, outcome === 'great' ? 'called' : outcome === 'not_interested' ? 'not_interested' : 'snoozed']);
    revalidatePath(`/contacts/${contactId}`); revalidatePath('/today');
    return { ok: true };
  });
}
