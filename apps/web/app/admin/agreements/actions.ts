'use server';
/**
 * Staff actions on PropTx agreements. Approval is never a button: an agreement turns "approved" only when its
 * PropTx access key reads data (verifyKey), or when an owner overrides with a written reason. Everything is audited.
 */
import { revalidatePath } from 'next/cache';
import { adminDb, requireStaff, audit } from '@/lib/admin';
import { sealKey, verifyKey } from '@/lib/feed-keys';

const MOVES = ['vendor_signed', 'waiting_broker', 'waiting_proptx', 'declined', 'expired', 'paused'] as const;

async function event(id: string, status: string, note: string | null, actor = 'staff') {
  await adminDb().query(`insert into board_agreement_events (agreement_id, org_id, status, note, actor)
    select id, org_id, $2, $3, $4 from board_agreements where id = $1`, [id, status, note, actor]);
}

export async function moveAgreement(form: FormData) {
  const s = await requireStaff('support');
  const id = String(form.get('id')), to = String(form.get('to')), note = String(form.get('note') ?? '').trim() || null;
  if (!(MOVES as readonly string[]).includes(to)) return;
  const r = await adminDb().query<{ org_id: string }>(`update board_agreements set status = $2::agreement_status, status_reason = $3, updated_at = now() where id = $1 returning org_id`, [id, to, note]);
  if (!r.rows[0]) return;
  await event(id, to, note); await audit(s, `agreement.${to}`, r.rows[0].org_id, { id, note });
  revalidatePath('/admin/agreements');
}

export async function saveDetails(form: FormData) {
  const s = await requireStaff('support');
  const id = String(form.get('id'));
  const ref = String(form.get('ref') ?? '').trim() || null, bor = String(form.get('bor') ?? '').trim() || null;
  const exp = String(form.get('expires') ?? '').trim(); const expires = /^\d{4}-\d{2}-\d{2}$/.test(exp) ? exp : null;
  const r = await adminDb().query<{ org_id: string }>(`update board_agreements set proptx_ref = $2, broker_of_record = $3, expires_at = $4, updated_at = now() where id = $1 returning org_id`, [id, ref, bor, expires]);
  if (r.rows[0]) await audit(s, 'agreement.details', r.rows[0].org_id, { id, ref, expires });
  revalidatePath('/admin/agreements');
}

/** Paste the PropTx key → encrypted → tested live → approved automatically if it reads data. */
export async function setKeyAndVerify(form: FormData) {
  const s = await requireStaff('owner');
  const id = String(form.get('id')), token = String(form.get('token') ?? '').trim();
  if (token.length < 16) return;
  const db = adminDb();
  await db.query(`insert into board_agreement_keys (agreement_id, ciphertext, set_by) values ($1,$2,$3)
    on conflict (agreement_id) do update set ciphertext = excluded.ciphertext, set_by = excluded.set_by, set_at = now()`, [id, sealKey(token), s.userId]);
  const v = await verifyKey(token);
  const r = await db.query<{ org_id: string }>(v.ok
    ? `update board_agreements set status = 'approved', approved_at = coalesce(approved_at, now()), verified_at = now(), verify_error = null, updated_at = now() where id = $1 returning org_id`
    : `update board_agreements set verify_error = $2, updated_at = now() where id = $1 returning org_id`, v.ok ? [id] : [id, v.error]);
  if (r.rows[0]) {
    await event(id, v.ok ? 'approved' : 'key_failed', v.ok ? 'Key verified: data switched on' : v.error ?? null, 'system');
    await audit(s, v.ok ? 'agreement.key_verified' : 'agreement.key_failed', r.rows[0].org_id, { id, error: v.error });
  }
  revalidatePath('/admin/agreements');
}

/** Owner-only override (e.g. PropTx confirmed by email before the key arrived). Needs a reason. */
export async function overrideApprove(form: FormData) {
  const s = await requireStaff('owner');
  const id = String(form.get('id')), reason = String(form.get('reason') ?? '').trim();
  if (reason.length < 10) return;
  const r = await adminDb().query<{ org_id: string }>(`update board_agreements set status = 'approved', approved_at = now(), status_reason = $2, verify_error = null, updated_at = now() where id = $1 returning org_id`, [id, `Override: ${reason}`]);
  if (r.rows[0]) { await event(id, 'approved', `Override: ${reason}`); await audit(s, 'agreement.override_approved', r.rows[0].org_id, { id, reason }); }
  revalidatePath('/admin/agreements');
}
