'use server';

/** Staff verify brokerage registrations and the authority to open a team separately. */
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { adminDb, requireStaff, audit } from '@/lib/admin';
import { lockBrokerage } from '../../(auth)/onboarding/workspace';

const REGISTRATION = /^[0-9A-Za-z-]{4,20}$/;

export async function verifyBrokerage(form: FormData) {
  const s = await requireStaff('support');
  const parsed = z.object({ id: z.string().uuid(), reco: z.string().trim().regex(REGISTRATION).transform((value) => value.toUpperCase()) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect('/admin/brokerages?review=invalid-registration');
  const { id, reco } = parsed.data;
  try {
    const saved = await adminDb().query(
      'update brokerages set verified_at = now(), verified_by = $2, reco_number = $3 where id = $1 and verified_at is null',
      [id, s.userId, reco]);
    if (saved.rowCount) await audit(s, 'brokerage.verified', null, { id, reco });
  } catch (e) {
    if ((e as { code?: string })?.code === '23505') redirect('/admin/brokerages?review=duplicate-registration');
    throw e;
  }
  revalidatePath('/admin/brokerages');
  redirect('/admin/brokerages');
}

export async function reviewTeamClaim(form: FormData) {
  const s = await requireStaff('support');
  const parsed = z.object({
    id: z.string().uuid(),
    decision: z.enum(['approve', 'decline']),
    confirmedEmail: z.string().trim().max(254).optional(),
    confirmedReco: z.string().trim().max(20).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect('/admin/brokerages?review=unavailable');
  const { id, decision, confirmedEmail, confirmedReco } = parsed.data;
  if (decision === 'approve' && (!z.string().email().safeParse(confirmedEmail).success || !REGISTRATION.test(confirmedReco ?? ''))) {
    redirect('/admin/brokerages?review=identity-mismatch');
  }

  const client = await adminDb().connect();
  let transactionOpen = false;
  let result = 'unavailable';
  try {
    await client.query('begin');
    transactionOpen = true;
    const claim = (await client.query<{ brokerage_id: string }>('select brokerage_id from brokerage_team_claims where id = $1', [id])).rows[0];
    if (claim) {
      await lockBrokerage(client, claim.brokerage_id);
      if (decision === 'approve') {
        const saved = await client.query(
          `update brokerage_team_claims c set status = 'approved', decided_at = now(), decided_by = $2
           from brokerages b
           where c.id = $1 and c.user_id <> $2 and c.status = 'pending' and c.brokerage_id = b.id
             and b.verified_at is not null and nullif(trim(b.reco_number), '') is not null
             and c.claimant_email = $3 and upper(c.reco_registration_no) = upper($4)
             and not exists (select 1 from organizations o where o.brokerage_id = b.id and o.kind = 'brokerage' and not o.is_demo)
             and not exists (select 1 from brokerage_team_claims x where x.brokerage_id = b.id and x.status = 'approved')`,
          [id, s.userId, confirmedEmail, confirmedReco]);
        result = saved.rowCount ? 'approved' : 'identity-mismatch';
      } else {
        const saved = await client.query(
          `update brokerage_team_claims set status = 'declined', decided_at = now(), decided_by = $2
           where id = $1 and user_id <> $2 and status = 'pending'`, [id, s.userId]);
        result = saved.rowCount ? 'declined' : 'unavailable';
      }
      if (result === 'approved' || result === 'declined') {
        const h = await headers();
        const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
        await client.query('insert into platform_audit (admin_user_id, action, org_id, detail, ip) values ($1,$2,null,$3,$4)',
          [s.userId, `brokerage.claim_${result}`, JSON.stringify({ claim: id, brokerage: claim.brokerage_id }), ip]);
      }
    }
    await client.query('commit');
    transactionOpen = false;
  } finally {
    if (transactionOpen) await client.query('rollback').catch(() => {});
    client.release();
  }
  revalidatePath('/admin/brokerages');
  redirect(`/admin/brokerages?review=${result}`);
}

export async function verifyMember(form: FormData) {
  const s = await requireStaff('support');
  const parsed = z.object({ org: z.string().uuid(), user: z.string().uuid(), decision: z.enum(['ok', 'reject']) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const { org, user, decision } = parsed.data;
  const ok = decision === 'ok';
  const saved = await adminDb().query(
    `update memberships set reco_verified_at = case when $3::boolean then now() else null end
     where org_id = $1 and user_id = $2 and keyline_role in ('agent','team_lead','broker_of_record')
       and (not $3 or nullif(trim(reco_registration_no), '') is not null)`, [org, user, ok]);
  if (saved.rowCount) await audit(s, ok ? 'member.reco_verified' : 'member.reco_rejected', org, { user });
  revalidatePath('/admin/brokerages');
}
