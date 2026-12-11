/** Search homes for sale (approved homeowners: VOW). Filters in the URL; "Save this search" feeds listing alerts. */
import { redirect } from 'next/navigation';
import { withOrg } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';
import { homeownerListingParams, homeownerListingScope, homeownerVisibleListing } from '@/lib/homeowner-listings';

const TYPES = [['', 'All'], ['detached', 'Houses'], ['semi', 'Semis'], ['town', 'Towns'], ['condo_apt', 'Condos']] as const;

async function save(form: FormData) {
  'use server';
  const h = await requireHomeowner('/home/search');
  const area = String(form.get('area') ?? '').trim().slice(0, 60);
  if (!area) redirect('/home/search');
  const type = String(form.get('type') ?? '');
  const maxPrice = Number(form.get('max'));
  const criteria = { type: TYPES.some(([v]) => v === type) ? type : '', max: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : null };
  const freq = ['instant', 'daily', 'weekly'].includes(String(form.get('freq'))) ? String(form.get('freq')) : 'daily';
  const r = await withOrg(h.orgId, (tx) => tx.query(
    `${homeownerListingScope} insert into saved_searches (org_id, contact_id, area, criteria, frequency)
      select $1,$2,$5::text,$6::jsonb,$7::text from listing_scope where not is_demo`,
    [...homeownerListingParams(h), area, JSON.stringify(criteria), freq]));
  if (!r.rowCount) redirect(`/home/search?area=${encodeURIComponent(area)}`);
  redirect(`/home/search?area=${encodeURIComponent(area)}&saved=1`);
}

export default async function Search({ searchParams }: { searchParams: Promise<{ area?: string; type?: string; max?: string; saved?: string }> }) {
  const h = await requireHomeowner('/home/search');
  const { area = '', type = '', max = '', saved } = await searchParams;
  const a = area.trim().slice(0, 60), fsa = /^[A-Z]\d[A-Z]$/i.test(a);
  const maxPrice = Number(max);
  const { access, rows } = await withOrg(h.orgId, async (tx) => {
    const access = (await tx.query<{ is_demo: boolean }>(`${homeownerListingScope} select is_demo from listing_scope`, homeownerListingParams(h))).rows[0];
    const rows = a && access ? (await tx.query<{ id: string; list_price: string; street_number: string; street_name: string; unit: string | null; city: string; property_type: string | null; beds: number | null; baths: number | null; list_date: string | null }>(
    `${homeownerListingScope}
     select l.id, l.list_price, l.street_number, l.street_name, l.unit, l.city, l.property_type::text, l.beds, l.baths, l.list_date::text
     from listings l cross join listing_scope scope where ${homeownerVisibleListing} and l.status = 'active' and l.list_price > 0
       and ${fsa ? `l.postal_code like upper($5) || '%'` : `lower(l.city) = lower($5)`}
       and ($6 = '' or l.property_type::text = $6) and ($7::numeric is null or l.list_price <= $7::numeric)
     order by l.list_date desc nulls last, l.id limit 60`,
    [...homeownerListingParams(h), a, TYPES.some(([v]) => v === type) ? type : '', Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : null])).rows : [];
    return { access, rows };
  });
  const money = (n: string) => '$' + Math.round(Number(n)).toLocaleString('en-CA');
  const input = { font: '400 16px Inter, sans-serif', padding: '12px 14px', borderRadius: 8, border: '1px solid #e5e7eb' } as const;
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '32px 20px', fontFamily: 'Inter, system-ui, sans-serif', color: '#030712', display: 'grid', gap: 14 }}>
      <a href="/home" style={{ color: '#111827', textDecoration: 'none', fontWeight: 500 }}>← My home</a>
      {access ? <form style={{ display: 'grid', gap: 8 }}>
        <input name="area" defaultValue={a} placeholder="City or postal code start (e.g. L5G)" aria-label="Area" required style={input} />
        <div style={{ display: 'flex', gap: 8 }}>
          <select name="type" defaultValue={type} aria-label="Home type" style={{ ...input, flex: 1 }}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input name="max" type="number" defaultValue={max} placeholder="Max price" aria-label="Max price" style={{ ...input, flex: 1 }} />
        </div>
        <button style={{ minHeight: 48, borderRadius: 8, border: 0, background: '#030712', color: '#fff', cursor: 'pointer' }}>Search</button>
      </form> : <p>Listing search is not available for your account. Ask your agent about access.</p>}
      {a && access ? <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong>{rows.length} homes for sale</strong></div>
        {!access.is_demo && (saved ? <p role="status" style={{ margin: 0, color: '#15803d' }}>Search saved.</p> : (
          <form action={save} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="hidden" name="area" value={a} /><input type="hidden" name="type" value={type} /><input type="hidden" name="max" value={max} />
            <select name="freq" defaultValue="daily" aria-label="How often" style={{ ...input, padding: 10 }}><option value="instant">Right away</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select>
            <button style={{ minHeight: 44, padding: '0 16px', borderRadius: 8, border: 0, background: '#030712', color: '#fff', cursor: 'pointer' }}>🔔 Save this search</button>
          </form>))}
        {rows.map((r) => (
          <a key={r.id} href={`/home/listing/${r.id}`} style={{ display: 'grid', gap: 2, background: '#fff', borderRadius: 18, padding: 14, color: '#030712', textDecoration: 'none', boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
            <strong style={{ fontSize: 18 }}>{money(r.list_price)}</strong>
            <span style={{ color: '#4b5563', fontSize: 14 }}>{[r.beds && `${r.beds} bd`, r.baths && `${r.baths} ba`, r.property_type?.replace('_apt', '')].filter(Boolean).join(' · ')}</span>
            <span style={{ color: '#4b5563', fontSize: 14 }}>{r.unit ? `${r.unit}-` : ''}{r.street_number} {r.street_name}, {r.city}</span>
          </a>))}
      </> : null}
    </main>
  );
}
