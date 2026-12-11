/** New valuation: pick the home (a client's, or any address), confirm the details, and Keyline finds the comparables. */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Wizard, type ClientHome } from './wizard';

export const dynamic = 'force-dynamic';

export default async function NewValuationPage({ searchParams }: { searchParams: Promise<{ contact?: string }> }) {
  const actor = await requireActor();
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const { contact } = await searchParams;
  const homes = await withOrg(actor.orgId, async (tx) => (await tx.query<ClientHome>(
    `select c.id as "contactId", trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')) as name, c.email,
            p.id as "propertyId", p.address_line as "addressLine", p.unit, p.city, p.postal_code as "postalCode",
            p.latitude::float as lat, p.longitude::float as lng, p.property_type as "propertyType", p.beds, p.baths::float as baths, p.sqft,
            p.year_built as "yearBuilt", o.purchase_price::float as "purchasePrice", extract(year from o.closing_date)::int as "boughtYear"
     from contacts c
     join ownerships o on o.contact_id = c.id and o.ended_at is null
     join properties p on p.id = o.property_id
     where c.assigned_user_id = $1 and c.status = 'active' and c.merged_into is null and p.latitude is not null
     order by c.first_name, c.last_name limit 2000`, [book])).rows);
  const start = contact ? homes.find((h) => h.contactId === contact) ?? null : null;

  return (
    <main className="kl-rise mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 md:px-6 md:py-8">
      <header className="grid gap-1">
        <a href="/valuations" className="text-sm text-muted-foreground hover:text-foreground">← Valuations</a>
        <h1 className="text-2xl font-semibold tracking-tight">New valuation</h1>
        <p className="text-sm text-muted-foreground">Three quick steps. Keyline finds the recent sales nearby and works out the value.</p>
      </header>
      <Wizard homes={homes} start={start} />
    </main>
  );
}
