'use server';

/** Brokerage seat decisions and safe, audited handover of an agent's book. */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { can, usesSeat, type Role } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireBroker } from '@/lib/broker';

const decisionInput = z.object({ id: z.string().uuid(), workspace: z.string().uuid(), decision: z.enum(['approve', 'decline']) });

export async function decideJoin(form: FormData) {
  const a = await requireBroker('brokerage.seats');
  const input = decisionInput.safeParse(Object.fromEntries(form));
  if (!input.success || input.data.workspace !== a.orgId) return;
  const { id, decision } = input.data;
  const ok = decision === 'approve';
  await withOrg(a.orgId, async (tx) => {
    const broker = (await tx.query<{ keyline_role: Role }>(
      'select keyline_role from memberships where org_id = $1 and user_id = $2 for update', [a.orgId, a.userId])).rows[0];
    if (!broker || !can({ ...a, role: broker.keyline_role }, 'brokerage.seats')) return;
    const r = (await tx.query<{ user_id: string; handle: string | null; reco: string | null }>(
      `update join_requests set status = $3, decided_by = $4, decided_at = now() where org_id = $1 and id = $2 and status = 'pending'
       returning user_id, handle::text, reco_registration_no as reco`, [a.orgId, id, ok ? 'approved' : 'declined', a.userId])).rows[0];
    if (!r) return;
    if (ok) {
      const handleFree = r.handle && !(await tx.query('select 1 from memberships where handle = $1', [r.handle])).rowCount;
      await tx.query(`insert into memberships (org_id, user_id, role, keyline_role, handle, reco_registration_no) values ($1,$2,'agent','agent',$3,$4)
                      on conflict (org_id, user_id) do nothing`, [a.orgId, r.user_id, handleFree ? r.handle : null, r.reco]);
      await tx.query('insert into auto_report_settings (org_id, user_id) values ($1,$2) on conflict do nothing', [a.orgId, r.user_id]);
    }
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,$3,$4)`,
      [a.orgId, a.userId, ok ? 'member.join_approved' : 'member.join_declined', JSON.stringify({ request: id, user: r.user_id })]);
  });
  revalidatePath('/broker/agents');
}

const removalInput = z.object({
  userId: z.string().uuid(),
  workspace: z.string().uuid(),
  reassignTo: z.string().uuid().or(z.literal('')).optional(),
});

export async function removeAgent(form: FormData) {
  const a = await requireBroker('brokerage.transfer_contacts');
  const input = removalInput.safeParse(Object.fromEntries(form));
  if (!input.success || input.data.workspace !== a.orgId || input.data.userId === a.userId || input.data.userId === input.data.reassignTo) {
    redirect('/broker/agents?removal=unavailable');
  }
  const { userId, reassignTo } = input.data;
  const result = await withOrg(a.orgId, async (tx) => {
    const workspace = (await tx.query<{ contacts_rule: string }>(
      'select contacts_rule from organizations where id = $1 and suspended_at is null for update', [a.orgId])).rows[0];
    if (!workspace) return 'unavailable';
    const seats = (await tx.query<{ user_id: string; keyline_role: Role }>(
      'select user_id, keyline_role from memberships where org_id = $1 and user_id = any($2::uuid[]) order by user_id for update',
      [a.orgId, [a.userId, userId, ...(reassignTo ? [reassignTo] : [])]])).rows;
    const broker = seats.find((m) => m.user_id === a.userId);
    const departing = seats.find((m) => m.user_id === userId);
    const replacement = seats.find((m) => m.user_id === reassignTo);
    if (!broker || !can({ ...a, role: broker.keyline_role }, 'brokerage.transfer_contacts') || !departing || !usesSeat(departing.keyline_role)) {
      return 'unavailable';
    }
    const hasBook = !!(await tx.query(`select 1
      where exists (select 1 from contacts where org_id = $1 and assigned_user_id = $2)
         or exists (select 1 from homeowner_accounts where org_id = $1 and agent_user_id = $2)`, [a.orgId, userId])).rowCount;
    if (hasBook && workspace.contacts_rule === 'go_with_agent') return 'policy';
    if ((reassignTo && (!replacement || !usesSeat(replacement.keyline_role))) || (hasBook && !replacement)) return 'replacement';

    let moved = 0;
    if (replacement && hasBook) {
      moved = (await tx.query(`update contacts set assigned_user_id = $3 where org_id = $1 and assigned_user_id = $2`,
        [a.orgId, userId, replacement.user_id])).rowCount ?? 0;
      await tx.query(
        `update homeowner_accounts h set agent_user_id = $3,
           status = case when h.status = 'approved' then 'pending'::portal_status else h.status end,
           approved_at = case when h.status = 'approved' then null else h.approved_at end
         where h.org_id = $1 and h.agent_user_id = $2
           and exists (select 1 from contacts c where c.org_id = h.org_id and c.id = h.contact_id and c.assigned_user_id = $3)`,
        [a.orgId, userId, replacement.user_id]);
    }
    await tx.query(`update board_agreements set status = 'paused', status_reason = 'Agent left the brokerage', updated_at = now()
                    where org_id = $1 and user_id = $2 and scope = 'agent' and status <> 'paused'`, [a.orgId, userId]);
    // Removing the link alone while leaving a viewer/assistant seat can turn a scoped
    // user into an unscoped viewer. End those dependent seats instead.
    await tx.query(`delete from memberships where org_id = $1 and
      (user_id = $2 or (works_for_user_id = $2 and keyline_role in ('assistant','viewer')))`, [a.orgId, userId]);
    await tx.query('update memberships set works_for_user_id = null where org_id = $1 and works_for_user_id = $2', [a.orgId, userId]);
    await tx.query('delete from auto_report_settings where org_id = $1 and user_id = $2', [a.orgId, userId]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'member.removed',$3)`,
      [a.orgId, a.userId, JSON.stringify({ user: userId, contactsReassignedTo: replacement?.user_id ?? null, contacts: moved })]);
    return 'removed';
  });
  revalidatePath('/broker/agents');
  redirect(`/broker/agents?removal=${result}`);
}
