'use server';
import { revalidatePath } from 'next/cache';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

/** Saves the agent's email branding. Colour only if the brokerage allows agents to change it. */
export async function saveEmailBrand(v: { color: string; photo: string; phone: string; signOff: string }) {
  const a = await requireActor();
  const color = /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : null, photo = /^https:\/\/\S+$/i.test(v.photo.trim()) ? v.photo.trim() : null;
  await withOrg(a.orgId, async (tx) => {
    const allow = (await tx.query<{ ok: boolean }>('select coalesce(agents_can_change_color, true) or $2 as ok from organizations where id = $1', [a.orgId, a.role === 'broker_of_record'])).rows[0]?.ok;
    await tx.query(`update memberships set email_color = case when $3 then $4 else email_color end, email_photo_url = $5, email_phone = nullif($6, ''), email_sign_off = nullif($7, '')
                    where org_id = $1 and user_id = $2`, [a.orgId, a.userId, !!allow, color, photo, v.phone.trim().slice(0, 30), v.signOff.trim().slice(0, 60)]);
  });
  revalidatePath('/me/email');
}
