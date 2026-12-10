/** Board agreements: the broker approves in PropTx; here they see who's waiting and mark it done. */
import { buttonVariants } from '@/components/ui/button';
import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireBroker, S, BrokerNav } from '@/lib/broker';

async function markApproved(form: FormData) {
  'use server';
  const a = await requireBroker('brokerage.approvals');
  const id = String(form.get('id'));
  await withOrg(a.orgId, async (tx) => {
    // The broker's OK moves it to "waiting for PropTx". Data switches on only when PropTx's key verifies.
    const r = await tx.query(`update board_agreements set status = 'waiting_proptx', updated_at = now() where id = $1 and status = 'waiting_broker' returning id`, [id]);
    if (!r.rowCount) return;
    await tx.query(`insert into board_agreement_events (agreement_id, org_id, status, actor) values ($1,$2,'waiting_proptx','broker')`, [id, a.orgId]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'board_agreement.broker_approved',$3)`, [a.orgId, a.userId, JSON.stringify({ id })]);
  });
  revalidatePath('/broker/approvals');
}

export default async function BrokerApprovals() {
  const a = await requireBroker('brokerage.approvals');
  const rows = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string; name: string; website: string; status: string; reason: string | null; updated: string }>(
    `select b.id, coalesce(u.full_name, u.email) as name, b.website, b.status::text, b.status_reason as reason, b.updated_at::date::text as updated
     from board_agreements b join users u on u.id = b.user_id where b.status in ('waiting_broker','declined','expired') order by b.updated_at`)).rows);
  return (
    <main className={S.main}>
      <BrokerNav />
      <h1 className={S.h1}>Approvals</h1>
      <p className={S.sub}>Agents need your OK in PropTx before sold prices show on their website.</p>
      {rows.length ? rows.map((r) => (
        <form key={r.id} action={markApproved} className="grid gap-2.5 rounded-xl bg-card p-6 shadow-card">
          <input type="hidden" name="id" value={r.id} />
          <div className="text-[17px] font-semibold">{r.name}</div>
          <div className="text-muted-foreground">{r.website} · {r.status === 'waiting_broker' ? `waiting since ${r.updated}` : r.status}{r.reason ? ` · ${r.reason}` : ''}</div>
          {r.status === 'waiting_broker' ? <div className="flex flex-wrap gap-2.5">
            <a href="https://www.proptx.ca" target="_blank" rel="noreferrer" className={buttonVariants({ variant: 'dark' })}>Open PropTx to approve</a>
            <button className={buttonVariants({ variant: 'secondary' })}>I approved it in PropTx</button></div> : null}
        </form>)) : <p className={S.sub}>Nobody is waiting.</p>}
    </main>
  );
}
