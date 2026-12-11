'use server';
/** Staff verify brokerages and realtors against RECO's public register. A realtor's TREB data needs this check. */
import { revalidatePath } from 'next/cache';
import { adminDb, requireStaff, audit } from '@/lib/admin';

export async function verifyBrokerage(form: FormData) {
  const s = await requireStaff('support');
  const id = String(form.get('id')), reco = String(form.get('reco') ?? '').trim() || null;
  await adminDb().query('update brokerages set verified_at = now(), verified_by = $2, reco_number = coalesce($3, reco_number) where id = $1', [id, s.userId, reco]);
  await audit(s, 'brokerage.verified', null, { id, reco });
  revalidatePath('/admin/brokerages');
}

export async function verifyMember(form: FormData) {
  const s = await requireStaff('support');
  const org = String(form.get('org')), user = String(form.get('user')), ok = form.get('decision') === 'ok';
  await adminDb().query(`update memberships set reco_verified_at = ${ok ? 'now()' : 'null'} where org_id = $1 and user_id = $2`, [org, user]);
  await audit(s, ok ? 'member.reco_verified' : 'member.reco_rejected', org, { user });
  revalidatePath('/admin/brokerages');
}
