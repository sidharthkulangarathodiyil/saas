/** Add my home: address (+ unit) → queued for Google + board match + value. */
import { redirect } from 'next/navigation';
import { withOrg } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';

async function add(form: FormData) {
  'use server';
  const h = await requireHomeowner('/home/add');
  const line = String(form.get('line') ?? '').trim().slice(0, 200), unit = String(form.get('unit') ?? '').trim().slice(0, 20);
  if (line.length < 5) redirect('/home/add?e=1');
  await withOrg(h.orgId, (tx) => tx.query(
    `insert into home_resolution_queue (org_id, contact_id, address_line, unit) values ($1,$2,$3,$4)`, [h.orgId, h.contactId, line, unit || null]));
  redirect('/home');
}

export default async function AddHome({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  await requireHomeowner('/home/add');
  const { e } = await searchParams;
  const input = { font: '400 16px Poppins, sans-serif', padding: '14px 16px', borderRadius: 14, border: '1.5px solid #e6e1f0' } as const;
  return (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '40px 22px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 28 }}>Which home?</h1>
      <form action={add} style={{ display: 'grid', gap: 12 }}>
        <input name="line" placeholder="Street address, city" autoComplete="street-address" required style={input} />
        <input name="unit" placeholder="Unit or suite (if any)" style={input} />
        {e ? <p role="alert" style={{ margin: 0, color: '#a3122e' }}>Enter your full street address.</p> : null}
        <button style={{ minHeight: 56, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer' }}>Find my home</button>
      </form>
      <p style={{ margin: 0, color: '#5c5870', fontSize: 13 }}>Google address suggestions plug in here once your Maps key is set (Places Autocomplete).</p>
    </main>
  );
}
