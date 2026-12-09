import { revalidatePath } from 'next/cache';
import { applyNextStep, type NextStep } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

async function decide(form: FormData) {
  'use server';
  const a = await requireActor();
  const id = String(form.get('id')), step = String(form.get('step')) as NextStep;
  if (!['moved', 'buyer', 'other_agent', 'stop'].includes(step)) return;
  const plan = applyNextStep(step);
  await withOrg(a.orgId, async (tx) => {
    const e = (await tx.query<{ contact_id: string }>(
      `update home_sold_events set next_step = $2, decided_by = $3, decided_at = now() where id = $1 and next_step is null returning contact_id`, [id, step, a.userId])).rows[0];
    if (!e) return;
    if (plan.homeReport !== 'paused') await tx.query(`update ownerships set ended_at = current_date where contact_id = $1 and ended_at is null`, [e.contact_id]);
    if (step === 'stop') await tx.query(`update contacts set report_every_months = null where id = $1`, [e.contact_id]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'home_sold.next_step',$3)`, [a.orgId, a.userId, JSON.stringify({ id, step, plan })]);
  });
  revalidatePath('/contacts');
}

export function HomeSoldSheet({ eventId, firstName, price }: { eventId: string; firstName: string; price: string | null }) {
  const opts: [NextStep, string][] = [['moved', 'They moved: add their new home'], ['buyer', "They're looking to buy"], ['other_agent', 'They used another agent'], ['stop', 'Stop for now']];
  return (
    <form action={decide} style={{ background: '#fff4e5', borderRadius: 20, padding: 20, display: 'grid', gap: 10 }}>
      <input type="hidden" name="id" value={eventId} />
      <strong>{firstName}'s home sold{price ? ` for $${Math.round(Number(price)).toLocaleString('en-CA')}` : ''}. What's next?</strong>
      <span style={{ color: '#5c5870', fontSize: 14 }}>Their home report is paused until you choose.</span>
      {opts.map(([v, l]) => <button key={v} name="step" value={v} style={{ minHeight: 46, borderRadius: 14, border: '1.5px solid #e6e1f0', background: '#fff', textAlign: 'left', padding: '0 14px', cursor: 'pointer' }}>{l}</button>)}
    </form>);
}
