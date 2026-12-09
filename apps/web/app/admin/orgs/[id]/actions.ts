'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { adminDb, audit, requireStaff } from '@/lib/admin';

const Id = z.string().uuid();
const done = (id: string) => revalidatePath(`/admin/orgs/${id}`);

export async function suspendOrg(form: FormData) {
  const s = await requireStaff('owner');
  const id = Id.parse(form.get('orgId')); const reason = String(form.get('reason') ?? '').trim().slice(0, 300);
  if (!reason) return;
  await adminDb().query('update organizations set suspended_at = now(), suspended_reason = $2 where id = $1', [id, reason]);
  await audit(s, 'org.suspended', id, { reason }); done(id);
}

export async function unsuspendOrg(form: FormData) {
  const s = await requireStaff('owner');
  const id = Id.parse(form.get('orgId'));
  await adminDb().query('update organizations set suspended_at = null, suspended_reason = null where id = $1', [id]);
  await audit(s, 'org.unsuspended', id); done(id);
}

export async function setSending(form: FormData) {
  const s = await requireStaff('support');
  const id = Id.parse(form.get('orgId')); const userId = Id.parse(form.get('userId'));
  const state = form.get('state') === 'paused' ? 'paused' : 'ok';
  await adminDb().query(
    `insert into sending_health (org_id, user_id, state, reason, warmup_day) values ($1,$2,$3,$4,$5)
     on conflict (org_id, user_id) do update set state = excluded.state, reason = excluded.reason, warmup_day = excluded.warmup_day, updated_at = now()`,
    [id, userId, state, state === 'paused' ? 'paused_by_staff' : null, state === 'ok' ? 0 : null]); // resume = warm up from 50/day
  await audit(s, state === 'paused' ? 'sending.paused' : 'sending.resumed', id, { userId }); done(id);
}

export async function setLimits(form: FormData) {
  const s = await requireStaff('owner');
  const id = Id.parse(form.get('orgId'));
  const homeLimit = z.coerce.number().int().min(0).max(100000).parse(form.get('homeLimit'));
  const trialDays = z.coerce.number().int().min(0).max(90).parse(form.get('trialDays') || 0);
  await adminDb().query(`update subscriptions set home_limit = $2, trial_ends_at = case when $3 > 0 then greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => $3) else trial_ends_at end, updated_at = now() where org_id = $1`,
    [id, homeLimit, trialDays]);
  await audit(s, 'org.limits_changed', id, { homeLimit, trialDays }); done(id);
}

export async function saveNote(form: FormData) {
  const s = await requireStaff('support');
  const id = Id.parse(form.get('orgId')); const note = String(form.get('note') ?? '').slice(0, 2000);
  await adminDb().query('update organizations set staff_note = $2 where id = $1', [id, note || null]);
  await audit(s, 'org.note_saved', id); done(id);
}
