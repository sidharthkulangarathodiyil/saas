/** Email design: how every monthly home report looks, previewed live with a real client. */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page } from '@/components/keyline/page';
import { EmailDesigner } from './designer';

export const dynamic = 'force-dynamic';

export default async function EmailPage() {
  const a = await requireActor();
  const r = await withOrg(a.orgId, async (tx) => (await tx.query<{ color: string | null; photo: string | null; phone: string | null; sign_off: string | null; can_color: boolean }>(
    `select coalesce(m.email_color, o.brand_color) as color, m.email_photo_url as photo, m.email_phone as phone, m.email_sign_off as sign_off,
            coalesce(o.agents_can_change_color, true) or m.keyline_role = 'broker_of_record' as can_color
     from memberships m join organizations o on o.id = m.org_id where m.org_id = $1 and m.user_id = $2`, [a.orgId, a.userId])).rows[0]!);
  return (
    <Page title="Your monthly email" subtitle="What every client receives each month. Change it on the left; the preview updates as you type." width="lg" back={{ href: '/me', label: 'Me' }}>
      <EmailDesigner canColor={r.can_color} initial={{ color: r.color ?? '#d1006f', photo: r.photo ?? '', phone: r.phone ?? '', signOff: r.sign_off ?? '' }} />
    </Page>
  );
}
