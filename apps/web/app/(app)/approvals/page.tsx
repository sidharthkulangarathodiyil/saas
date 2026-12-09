/** Agent approves homeowner accounts (VOW: broker–consumer relationship before sold data). */
import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { sendApprovedEmail } from '@/lib/mail';

async function decide(form: FormData) {
  'use server';
  const actor = await requireActor();
  const id = String(form.get('id')), ok = form.get('decision') === 'approve';
  const approved = await withOrg(actor.orgId, async (tx) => {
    const r = await tx.query<{ email: string; agent: string }>(
      `update homeowner_accounts set status = $2, approved_at = case when $2 = 'approved' then now() end
       where id = $1 and agent_user_id = $3 and status = 'pending'
       returning (select email from users where id = user_id) as email, (select coalesce(full_name, 'Your agent') from users where id = agent_user_id) as agent`,
      [id, ok ? 'approved' : 'declined', actor.worksForUserId ?? actor.userId]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,$3,$4)`,
      [actor.orgId, actor.userId, ok ? 'portal.approved' : 'portal.declined', JSON.stringify({ homeowner_account_id: id })]);
    return ok ? r.rows[0] : undefined;
  });
  if (approved) await sendApprovedEmail(approved.email, approved.agent, `${process.env.APP_BASE_URL}/home`);
  revalidatePath('/approvals'); revalidatePath('/today');
}

export default async function Approvals() {
  const actor = await requireActor();
  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<{ id: string; name: string; email: string; created_at: string }>(
    `select h.id, coalesce(nullif(trim(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'')), ''), c.email) as name, c.email, h.created_at::date::text as created_at
     from homeowner_accounts h join contacts c on c.id = h.contact_id
     where h.status = 'pending' and h.agent_user_id = $1 order by h.created_at`, [actor.worksForUserId ?? actor.userId])).rows);
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 32 }}>New homeowners</h1>
      <p style={{ margin: 0, color: '#5c5870' }}>{rows.length ? 'Approve people you know or are happy to work with.' : 'Nobody waiting.'}</p>
      {rows.map((r) => (
        <form key={r.id} action={decide} style={{ background: '#fff', borderRadius: 20, padding: 18, display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
          <input type="hidden" name="id" value={r.id} />
          <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{r.name}</div><div style={{ color: '#5c5870', fontSize: 14 }}>{r.email} · signed up {r.created_at}</div></div>
          <button name="decision" value="decline" style={{ minHeight: 44, padding: '0 16px', borderRadius: 12, border: '1.5px solid #e6e1f0', background: '#fff', cursor: 'pointer' }}>Decline</button>
          <button name="decision" value="approve" style={{ minHeight: 44, padding: '0 16px', borderRadius: 12, border: 0, background: '#d1006f', color: '#fff', cursor: 'pointer' }}>Approve</button>
        </form>
      ))}
    </main>
  );
}
