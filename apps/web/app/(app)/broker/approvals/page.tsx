/** Board agreements: the broker approves in PropTx; here they see who's waiting and mark it done. */
import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireBroker, S, BrokerNav } from '@/lib/broker';

async function markApproved(form: FormData) {
  'use server';
  const a = await requireBroker('brokerage.approvals');
  const id = String(form.get('id'));
  await withOrg(a.orgId, async (tx) => {
    await tx.query(`update board_agreements set status = 'approved', updated_at = now() where id = $1 and status = 'waiting_broker'`, [id]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'board_agreement.marked_approved',$3)`, [a.orgId, a.userId, JSON.stringify({ id })]);
  });
  revalidatePath('/broker/approvals');
}

export default async function BrokerApprovals() {
  const a = await requireBroker('brokerage.approvals');
  const rows = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string; name: string; website: string; status: string; reason: string | null; updated: string }>(
    `select b.id, coalesce(u.full_name, u.email) as name, b.website, b.status::text, b.status_reason as reason, b.updated_at::date::text as updated
     from board_agreements b join users u on u.id = b.user_id where b.status in ('waiting_broker','declined','expired') order by b.updated_at`)).rows);
  return (
    <main style={S.main}>
      <BrokerNav />
      <h1 style={S.h1}>Approvals</h1>
      <p style={S.sub}>Agents need your OK in PropTx before sold prices show on their website.</p>
      {rows.length ? rows.map((r) => (
        <form key={r.id} action={markApproved} style={{ ...S.card, padding: 22, display: 'grid', gap: 10 }}>
          <input type="hidden" name="id" value={r.id} />
          <div style={{ fontWeight: 600, fontSize: 17 }}>{r.name}</div>
          <div style={{ color: '#5c5870' }}>{r.website} · {r.status === 'waiting_broker' ? `waiting since ${r.updated}` : r.status}{r.reason ? ` · ${r.reason}` : ''}</div>
          {r.status === 'waiting_broker' ? <div style={{ display: 'flex', gap: 10 }}>
            <a href="https://www.proptx.ca" target="_blank" rel="noreferrer" style={{ minHeight: 48, padding: '0 18px', borderRadius: 14, background: '#14121f', color: '#fff', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Open PropTx to approve</a>
            <button style={{ minHeight: 48, padding: '0 18px', borderRadius: 14, border: '1.5px solid #e6e1f0', background: '#fff', cursor: 'pointer' }}>I approved it</button></div> : null}
        </form>)) : <p style={S.sub}>Nobody is waiting.</p>}
    </main>
  );
}
