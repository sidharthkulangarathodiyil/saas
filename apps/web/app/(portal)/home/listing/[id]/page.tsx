/** Listing page. Sold history shown because the viewer is an approved VOW client; listing brokerage credited. */
import { notFound } from 'next/navigation';
import { getPool } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';

export default async function Listing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const h = await requireHomeowner(`/home/listing/${id}`);
  const db = getPool();
  // Sold history is VOW data: only under a live VOW agreement for this homeowner's agent (or the whole brokerage).
  const vow = (await db.query<{ ok: boolean }>(`select org_has_feed($1, 'vow', $2) as ok`, [h.orgId, h.agentUserId])).rows[0]?.ok === true;
  const l = (await db.query<{ list_price: string; street_number: string; street_name: string; unit: string | null; postal_code: string; city: string; property_type: string;
    beds: number | null; baths: number | null; sqft: number | null; list_date: string | null; listing_brokerage: string | null; status: string }>(
    `select list_price, street_number, street_name, unit, postal_code, city, property_type::text, beds, baths, sqft, list_date::text, listing_brokerage, status::text
     from listings where id = $1 and transaction_type = 'sale'`, [id])).rows[0];
  if (!l) notFound();
  const history = !vow ? [] : (await db.query<{ status: string; price: string | null; on: string | null }>(
    `select status::text, coalesce(sold_price, list_price) as price, coalesce(closing_date, list_date)::text as on
     from listings where postal_code = $1 and street_number = $2 and coalesce(unit,'') = coalesce($3,'') and transaction_type = 'sale' and id <> $4
     order by coalesce(closing_date, list_date) desc nulls last limit 6`, [l.postal_code, l.street_number, l.unit, id])).rows;
  const money = (n: string | number) => '$' + Math.round(Number(n)).toLocaleString('en-CA');
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '32px 20px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 14 }}>
      <a href="/home/search" style={{ color: '#6d3ff2', textDecoration: 'none', fontWeight: 500 }}>← Search</a>
      <div style={{ fontSize: 30, fontWeight: 600 }}>{money(l.list_price)}</div>
      <div>{l.unit ? `${l.unit}-` : ''}{l.street_number} {l.street_name}, {l.city}</div>
      <div style={{ color: '#5c5870' }}>{[l.beds && `${l.beds} beds`, l.baths && `${l.baths} baths`, l.sqft && `${l.sqft.toLocaleString('en-CA')} sq ft`, l.property_type.replace('_apt', '')].filter(Boolean).join(' · ')}{l.list_date ? ` · listed ${l.list_date}` : ''}</div>
      <section style={{ background: '#fff', borderRadius: 20, padding: 18, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
        <strong>History of this home</strong>
        {history.length ? history.map((h, i) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #efebf8' }}><span>{h.status === 'sold' ? 'Sold' : h.status}</span><span style={{ color: '#5c5870' }}>{h.on ?? ''} · {h.price ? money(h.price) : '—'}</span></div>)
          : <p style={{ color: '#5c5870', margin: '6px 0 0' }}>No earlier sales on record.</p>}
      </section>
      <a href="/home/ask" style={{ minHeight: 54, borderRadius: 16, background: '#d1006f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', fontWeight: 500 }}>Ask about this home</a>
      <p style={{ margin: 0, fontSize: 12, color: '#5c5870' }}>Listing courtesy of {l.listing_brokerage ?? 'the listing brokerage'}. Sold information shown to registered clients for personal use only. Deemed reliable but not guaranteed.</p>
    </main>
  );
}
