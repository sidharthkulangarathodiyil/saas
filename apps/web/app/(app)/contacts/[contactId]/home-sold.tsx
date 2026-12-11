import { revalidatePath } from 'next/cache';
import { applyNextStep, type NextStep } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { isContactUuid, loadContactAccess } from '@/lib/contact-access';
import { Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

async function decide(form: FormData) {
  'use server';
  const a = await requireActor();
  const id = form.get('id'), contactId = form.get('contactId'), step = String(form.get('step')) as NextStep;
  if (!isContactUuid(id) || !isContactUuid(contactId) || !['moved', 'buyer', 'other_agent', 'stop'].includes(step)) return;
  const plan = applyNextStep(step);
  const saved = await withOrg(a.orgId, async (tx) => {
    if (!(await loadContactAccess(tx, a, contactId, 'people.write', 'update'))) return false;
    const e = (await tx.query<{ contact_id: string }>(
      `update home_sold_events set next_step = $2, decided_by = $3, decided_at = now()
       where id = $1 and org_id = $4 and contact_id = $5 and next_step is null returning contact_id`, [id, step, a.userId, a.orgId, contactId])).rows[0];
    if (!e) return false;
    if (plan.homeReport !== 'paused') await tx.query(`update ownerships set ended_at = current_date where contact_id = $1 and ended_at is null`, [e.contact_id]);
    if (step === 'stop') await tx.query(`update contacts set report_every_months = null where id = $1`, [e.contact_id]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'home_sold.next_step',$3)`, [a.orgId, a.userId, JSON.stringify({ id, step, plan })]);
    return true;
  });
  if (saved) {
    revalidatePath(`/contacts/${contactId}`); revalidatePath('/today');
  }
}

export function HomeSoldSheet({ eventId, contactId, firstName }: { eventId: string; contactId: string; firstName: string }) {
  const opts: [NextStep, string][] = [['moved', 'They moved: add their new home'], ['buyer', "They're looking to buy"], ['other_agent', 'They used another agent'], ['stop', 'Stop for now']];
  return (
    <form action={decide} className="grid gap-3 rounded-xl bg-warning-soft p-5">
      <input type="hidden" name="id" value={eventId} />
      <input type="hidden" name="contactId" value={contactId} />
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card shadow-card"><Home className="size-5 text-orange" /></span>
        <div><strong className="block">{firstName}'s home sold. What's next?</strong>
          <span className="text-sm text-muted-foreground">Their home report is paused until you choose.</span></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {opts.map(([v, l]) => <Button key={v} name="step" value={v} className="h-auto min-h-12 justify-start whitespace-normal py-3 text-left">{l}</Button>)}
      </div>
    </form>);
}
