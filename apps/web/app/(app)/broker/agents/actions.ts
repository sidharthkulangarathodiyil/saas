'use server';
/**
 * Brokerage membership changes, decided by the broker of record (or office manager):
 *   approve/decline a realtor's request to join the team workspace;
 *   remove an agent who leaves: access ends at once, their clients stay with the brokerage and are reassigned,
 *   their personal TREB agreements in this workspace are paused (the approval was tied to this brokerage).
 * Every change is in the audit log.
 */
import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireBroker } from '@/lib/broker';

export async function decideJoin(form: FormData) {
  const a = await requireBroker('brokerage.seats');
  const id = String(form.get('id')), ok = form.get('decision') === 'approve';
  await withOrg(a.orgId, async (tx) => {
    const r = (await tx.query<{ user_id: string; handle: string | null; reco: string | null }>(
      `update join_requests set status = $2, decided_by = $3, decided_at = now() where id = $1 and status = 'pending'
       returning user_id, handle::text, reco_registration_no as reco`, [id, ok ? 'approved' : 'declined', a.userId])).rows[0];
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

export async function removeAgent(form: FormData) {
  const a = await requireBroker('brokerage.seats');
  const userId = String(form.get('userId')), to = String(form.get('reassignTo') || a.userId);
  if (userId === a.userId) return; // a broker can't remove themselves here
  await withOrg(a.orgId, async (tx) => {
    const target = (await tx.query('select 1 from memberships where org_id = $1 and user_id = $2', [a.orgId, to])).rowCount ? to : a.userId;
    const moved = await tx.query(`update contacts set assigned_user_id = $3 where org_id = $1 and assigned_user_id = $2`, [a.orgId, userId, target]);
    await tx.query(`update board_agreements set status = 'paused', status_reason = 'Agent left the brokerage', updated_at = now()
                    where org_id = $1 and user_id = $2 and scope = 'agent' and status <> 'paused'`, [a.orgId, userId]);
    await tx.query('update memberships set works_for_user_id = null where org_id = $1 and works_for_user_id = $2', [a.orgId, userId]);
    await tx.query('delete from memberships where org_id = $1 and user_id = $2', [a.orgId, userId]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'member.removed',$3)`,
      [a.orgId, a.userId, JSON.stringify({ user: userId, contactsReassignedTo: target, contacts: moved.rowCount })]);
  });
  revalidatePath('/broker/agents');
}
