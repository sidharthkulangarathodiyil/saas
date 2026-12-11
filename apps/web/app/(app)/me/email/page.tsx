/** Email design: how every monthly home report looks, previewed live with a real client. */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page } from '@/components/keyline/page';
import { isContactUuid } from '@/lib/contact-access';
import { EmailDesigner } from './designer';

export const dynamic = 'force-dynamic';

export default async function EmailPage({ searchParams }: { searchParams: Promise<{contact?:string}> }) {
  const a = await requireActor();
  const {contact} = await searchParams;
  const target = isContactUuid(contact) ? contact : undefined;
  const book = a.role === 'assistant' && a.worksForUserId ? a.worksForUserId : a.userId;
  const r = await withOrg(a.orgId, async (tx) => (await tx.query<{ color: string | null; photo: string | null; phone: string | null; sign_off: string | null; can_color: boolean }>(
    `select coalesce(m.email_color, o.brand_color) as color, m.email_photo_url as photo, m.email_phone as phone, m.email_sign_off as sign_off,
            coalesce(o.agents_can_change_color, true) or m.keyline_role = 'broker_of_record' as can_color
     from memberships m join organizations o on o.id = m.org_id where m.org_id = $1 and m.user_id = $2`, [a.orgId, book])).rows[0]!);
  return (
    <Page title="Report preview" subtitle="See what homeowners receive. Nothing is sent from this screen." width="lg" back={{ href: '/people/reports', label: 'Home reports' }}>
      <EmailDesigner key={target} contact={target} readOnly={book !== a.userId} canColor={r.can_color} initial={{ color: r.color ?? '#d1006f', photo: r.photo ?? '', phone: r.phone ?? '', signOff: r.sign_off ?? '' }} />
      <a href="/people/reports#delivery" className="justify-self-start text-sm font-medium underline underline-offset-4">Continue to delivery settings →</a>
    </Page>
  );
}
