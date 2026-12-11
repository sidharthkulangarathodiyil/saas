/** Listing page. Sold history shown because the viewer is an approved VOW client; listing brokerage credited. */
import { notFound } from 'next/navigation';
import { withOrg } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';
import { homeownerListingParams, homeownerListingScope, homeownerVisibleListing } from '@/lib/homeowner-listings';

export default async function Listing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const h = await requireHomeowner(`/home/listing/${id}`);
  const { listing: l, history } = await withOrg(h.orgId, async (tx) => {
    const scope = homeownerListingParams(h);
    const listing = (await tx.query<{ list_price: string; street_number: string | null; street_name: string | null; unit: string | null;
      postal_code: string | null; city: string | null; property_type: string | null;
      beds: number | null; baths: number | null; sqft: number | null; list_date: string | null; listing_brokerage: string | null }>(
      `${homeownerListingScope}
       select l.list_price, l.street_number, l.street_name, l.unit, l.postal_code, l.city, l.property_type::text, l.beds, l.baths,
              l.sqft, l.list_date::text, l.listing_brokerage
       from listings l cross join listing_scope scope
       where ${homeownerVisibleListing} and l.id = $5 and l.status = 'active' and l.list_price > 0`, [...scope, id])).rows[0];
    const history = listing?.postal_code && listing.street_number && listing.street_name ? (await tx.query<{ price: string; on: string }>(
      `${homeownerListingScope}
       select l.sold_price as price, l.closing_date::text as on
       from listings l cross join listing_scope scope
       where ${homeownerVisibleListing} and l.status = 'sold' and l.sold_price > 0 and l.closing_date <= current_date
         and l.postal_code = $5 and btrim(l.street_number) = btrim($6)
         and lower(btrim(l.street_name)) = lower(btrim($7))
         and lower(btrim(coalesce(l.unit, ''))) = lower(btrim(coalesce($8, '')))
         and l.id <> $9
       order by l.closing_date desc, l.id limit 6`, [...scope, listing.postal_code, listing.street_number, listing.street_name, listing.unit, id])).rows : [];
    return { listing, history };
  });
  if (!l) notFound();
  const money = (n: string | number) => '$' + Math.round(Number(n)).toLocaleString('en-CA');
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '32px 20px', fontFamily: 'Inter, system-ui, sans-serif', color: '#030712', display: 'grid', gap: 14 }}>
      <a href="/home/search" style={{ color: '#111827', textDecoration: 'none', fontWeight: 500 }}>← Search</a>
      <div style={{ fontSize: 30, fontWeight: 600 }}>{money(l.list_price)}</div>
      <div>{l.unit ? `${l.unit}-` : ''}{l.street_number} {l.street_name}, {l.city}</div>
      <div style={{ color: '#4b5563' }}>{[l.beds && `${l.beds} beds`, l.baths && `${l.baths} baths`, l.sqft && `${l.sqft.toLocaleString('en-CA')} sq ft`, l.property_type?.replace('_apt', '')].filter(Boolean).join(' · ')}{l.list_date ? ` · listed ${l.list_date}` : ''}</div>
      <section style={{ background: '#fff', borderRadius: 20, padding: 18, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
        <strong>History of this home</strong>
        {history.length ? history.map((h, i) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f3f4f6' }}><span>Sold</span><span style={{ color: '#4b5563' }}>{h.on} · {money(h.price)}</span></div>)
          : <p style={{ color: '#4b5563', margin: '6px 0 0' }}>No earlier sales on record.</p>}
      </section>
      <a href="/home/ask" style={{ minHeight: 54, borderRadius: 8, background: '#030712', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', fontWeight: 500 }}>Ask about this home</a>
      <p style={{ margin: 0, fontSize: 12, color: '#4b5563' }}>Listing courtesy of {l.listing_brokerage ?? 'the listing brokerage'}. Sold information shown to registered clients for personal use only. Deemed reliable but not guaranteed.</p>
    </main>
  );
}
