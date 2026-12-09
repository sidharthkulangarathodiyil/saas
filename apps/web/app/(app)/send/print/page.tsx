/** Door hangers: pick streets, get a print-ready page with a tracked QR code. */
import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { can } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

async function create(form: FormData) {
  'use server';
  const a = await requireActor();
  if (!can(a, 'print.order')) redirect('/today');
  const streets = String(form.get('streets') ?? '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const pieces = Math.min(5000, Math.max(1, Number(form.get('pieces')) || 100));
  const kind = form.get('kind') === 'postcard' ? 'postcard' : 'door_hanger';
  const id = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string }>(
    `insert into print_campaigns (org_id, user_id, kind, streets, pieces, qr_token) values ($1,$2,$3,$4,$5,$6) returning id`,
    [a.orgId, a.worksForUserId ?? a.userId, kind, streets, pieces, randomBytes(9).toString('base64url')])).rows[0]!.id);
  redirect(`/print/${id}`);
}

export default async function PrintPage() {
  const a = await requireActor();
  const past = await withOrg(a.orgId, async (tx) => (await tx.query<{ id: string; kind: string; streets: string[]; pieces: number; scans: number; created_at: string }>(
    `select id, kind, streets, pieces, scans, created_at::date::text from print_campaigns order by created_at desc limit 20`)).rows);
  const input = { font: '400 16px Poppins, sans-serif', padding: '12px 14px', borderRadius: 14, border: '1.5px solid #e6e1f0' } as const;
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 18 }}>
      <h1 style={{ margin: 0, fontSize: 32 }}>Door hangers and postcards</h1>
      <form action={create} style={{ background: '#fff', borderRadius: 24, padding: 24, display: 'grid', gap: 12, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
        <label style={{ display: 'grid', gap: 6, fontWeight: 500 }}>Streets (one per line)<textarea name="streets" rows={4} placeholder={'Elmwood Ave N\nMineola Rd E'} style={input} /></label>
        <div style={{ display: 'flex', gap: 10 }}>
          <select name="kind" aria-label="Kind" style={{ ...input, flex: 1 }}><option value="door_hanger">Door hanger</option><option value="postcard">Postcard</option></select>
          <input name="pieces" type="number" min={1} max={5000} defaultValue={150} aria-label="How many" style={{ ...input, flex: 1 }} />
        </div>
        <p style={{ margin: 0, color: '#5c5870', fontSize: 14 }}>Printed mail isn't covered by CASL, but check your board's rules on soliciting and never target homes listed with another agent.</p>
        <button style={{ minHeight: 54, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer' }}>Make print file</button>
      </form>
      {past.map((p) => <a key={p.id} href={`/print/${p.id}`} style={{ color: '#14121f', textDecoration: 'none', background: '#fff', borderRadius: 16, padding: 14 }}>
        {p.created_at} · {p.kind.replace('_', ' ')} · {p.pieces} pieces{p.streets.length ? ` · ${p.streets.slice(0, 2).join(', ')}` : ''} · <strong>{p.scans} scans</strong></a>)}
    </main>
  );
}
