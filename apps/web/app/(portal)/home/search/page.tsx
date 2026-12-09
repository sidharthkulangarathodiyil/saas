/** Search homes for sale (approved homeowners: VOW). Filters in the URL; "Save this search" feeds alerts + area reports. */
import { redirect } from 'next/navigation';
import { withOrg, getPool } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';

const TYPES = [['', 'All'], ['detached', 'Houses'], ['semi', 'Semis'], ['town', 'Towns'], ['condo_apt', 'Condos']] as const;

async function save(form: FormData) {
  'use server';
  const h = await requireHomeowner('/home/search');
  const area = String(form.get('area') ?? '').trim().slice(0, 60);
  if (!area) redirect('/home/search');
  const criteria = { type: String(form.get('type') ?? ''), max: Number(form.get('max')) || null };
  const freq = ['instant', 'daily', 'weekly'].includes(String(form.get('freq'))) ? String(form.get('freq')) : 'daily';
  await withOrg(h.orgId, (tx) => tx.query(
    `insert into saved_searches (org_id, contact_id, area, criteria, frequency) values ($1,$2,$3,$4,$5)`,
    [h.orgId, h.contactId, area, JSON.stringify(criteria), freq]));
  redirect(`/home/search?area=${encodeURIComponent(area)}&saved=1`);
}

export default async function Search({ searchParams }: { searchParams: Promise<{ area?: string; type?: string; max?: string; saved?: string }> }) {
  await requireHomeowner('/home/search');
  const { area = '', type = '', max = '', saved } = await searchParams;
  const a = area.trim(), fsa = /^[A-Z]\d[A-Z]$/i.test(a);
  const rows = a ? (await getPool().query<{ id: string; list_price: string; street_number: string; street_name: string; unit: string | null; city: string; property_type: string; beds: number | null; baths: number | null; list_date: string | null }>(
    `select id, list_price, street_number, street_name, unit, city, property_type::text, beds, baths, list_date::text
     from listings where status = 'active' and transaction_type = 'sale'
       and ${fsa ? `postal_code like upper($1) || '%'` : `lower(city) = lower($1)`}
       and ($2 = '' or property_type::text = $2) and ($3::numeric is null or list_price <= $3::numeric)
     order by list_date desc nulls last limit 60`, [a, TYPES.some(([v]) => v === type) ? type : '', max ? Number(max) : null])).rows : [];
  const money = (n: string) => '$' + Math.round(Number(n)).toLocaleString('en-CA');
  const input = { font: '400 16px Poppins, sans-serif', padding: '12px 14px', borderRadius: 14, border: '1.5px solid #e6e1f0' } as const;
  return (
    <main style={{ maxWidth: 560, margin: '0 auto', padding: '32px 20px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 14 }}>
      <a href="/home" style={{ color: '#6d3ff2', textDecoration: 'none', fontWeight: 500 }}>← My home</a>
      <form style={{ display: 'grid', gap: 8 }}>
        <input name="area" defaultValue={a} placeholder="City or postal code start (e.g. L5G)" aria-label="Area" required style={input} />
        <div style={{ display: 'flex', gap: 8 }}>
          <select name="type" defaultValue={type} aria-label="Home type" style={{ ...input, flex: 1 }}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input name="max" type="number" defaultValue={max} placeholder="Max price" aria-label="Max price" style={{ ...input, flex: 1 }} />
        </div>
        <button style={{ minHeight: 48, borderRadius: 14, border: 0, background: '#14121f', color: '#fff', cursor: 'pointer' }}>Search</button>
      </form>
      {a ? <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong>{rows.length} homes for sale</strong></div>
        {saved ? <p role="status" style={{ margin: 0, color: '#0b5e41' }}>Search saved ✓ You'll get new matches and a monthly {a} report.</p> : (
          <form action={save} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="hidden" name="area" value={a} /><input type="hidden" name="type" value={type} /><input type="hidden" name="max" value={max} />
            <select name="freq" defaultValue="daily" aria-label="How often" style={{ ...input, padding: 10 }}><option value="instant">Right away</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select>
            <button style={{ minHeight: 44, padding: '0 16px', borderRadius: 14, border: 0, background: '#d1006f', color: '#fff', cursor: 'pointer' }}>🔔 Save this search</button>
          </form>)}
        {rows.map((r) => (
          <a key={r.id} href={`/home/listing/${r.id}`} style={{ display: 'grid', gap: 2, background: '#fff', borderRadius: 18, padding: 14, color: '#14121f', textDecoration: 'none', boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
            <strong style={{ fontSize: 18 }}>{money(r.list_price)}</strong>
            <span style={{ color: '#5c5870', fontSize: 14 }}>{[r.beds && `${r.beds} bd`, r.baths && `${r.baths} ba`, r.property_type.replace('_apt', '')].filter(Boolean).join(' · ')}</span>
            <span style={{ color: '#5c5870', fontSize: 14 }}>{r.unit ? `${r.unit}-` : ''}{r.street_number} {r.street_name}, {r.city}</span>
          </a>))}
      </> : null}
    </main>
  );
}
