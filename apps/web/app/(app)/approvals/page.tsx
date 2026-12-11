/** Agent approves homeowner accounts (VOW: broker–consumer relationship before sold data). */
import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { sendApprovedEmail } from '@/lib/mail';
import { Check, UserRound } from 'lucide-react';
import { Page, Empty } from '@/components/keyline/page';
import { Stagger } from '@/components/keyline/motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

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
    <Page title="New homeowners" subtitle={rows.length ? 'Approve people you know or are happy to work with.' : undefined}>
      {rows.length ? (
        <Stagger className="grid gap-3">
          {rows.map((r) => (
            <Card key={r.id} id={`approval-${r.id}`} tabIndex={-1} className="scroll-mt-20 p-4 target:ring-2 target:ring-primary/40">
              <form action={decide} className="flex flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={r.id} />
                <span className="grid size-11 place-items-center rounded-full bg-secondary"><UserRound className="size-5 text-violet" /></span>
                <div className="min-w-0 flex-1"><div className="font-semibold">{r.name}</div>
                  <div className="text-sm text-muted-foreground">{r.email} · signed up {r.created_at}</div></div>
                <Button name="decision" value="decline" size="sm">Decline</Button>
                <Button name="decision" value="approve" size="sm" variant="primary"><Check />Approve</Button>
              </form>
            </Card>
          ))}
        </Stagger>
      ) : <Empty art="key" title="Nobody waiting" line="When a homeowner signs up on your page, they'll show up here for you to approve." />}
    </Page>
  );
}
