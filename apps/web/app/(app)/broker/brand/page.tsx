import { redirect } from 'next/navigation';
import { z } from 'zod';
import { withOrg } from '@keyline/db';
import { requireBroker, S, BrokerNav } from '@/lib/broker';

const Input = z.object({
  brokerageName: z.string().trim().min(2).max(160), mailingAddress: z.string().trim().min(10).max(200),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/), canPhoto: z.string().optional(), canColor: z.string().optional(),
});

async function save(form: FormData) {
  'use server';
  const a = await requireBroker('brokerage.brand');
  const v = Input.safeParse(Object.fromEntries(form));
  if (!v.success) redirect('/broker/brand?e=1');
  await withOrg(a.orgId, async (tx) => {
    await tx.query(`update organizations set brokerage_name = $2, mailing_address = $3, brand_color = $4, agents_can_add_photo = $5, agents_can_change_color = $6 where id = $1`,
      [a.orgId, v.data.brokerageName, v.data.mailingAddress, v.data.color, v.data.canPhoto === 'on', v.data.canColor === 'on']);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'brand.updated',$3)`, [a.orgId, a.userId, JSON.stringify(v.data)]);
  });
  redirect('/broker/brand?saved=1');
}

export default async function BrokerBrand({ searchParams }: { searchParams: Promise<{ saved?: string; e?: string }> }) {
  const a = await requireBroker('brokerage.brand');
  const { saved, e } = await searchParams;
  const o = await withOrg(a.orgId, async (tx) => (await tx.query<{ brokerage_name: string | null; mailing_address: string; brand_color: string | null; agents_can_add_photo: boolean; agents_can_change_color: boolean }>(
    'select brokerage_name, mailing_address, brand_color, agents_can_add_photo, agents_can_change_color from organizations where id = $1', [a.orgId])).rows[0]!);
  const input = { font: '400 16px Poppins, sans-serif', padding: '14px 16px', borderRadius: 14, border: '1.5px solid #e6e1f0' } as const;
  const lab = { display: 'grid', gap: 6, fontSize: 14, fontWeight: 500 } as const;
  return (
    <main style={S.main}>
      <BrokerNav />
      <h1 style={S.h1}>Brand</h1>
      <p style={S.sub}>Set it once. Every agent's emails, reports, website and print use it.</p>
      <form action={save} style={{ ...S.card, padding: 24, display: 'grid', gap: 16, maxWidth: 560 }}>
        <label style={lab}>Registered brokerage name (shown exactly like this)<input name="brokerageName" defaultValue={o.brokerage_name ?? ''} required style={input} /></label>
        <label style={lab}>Mailing address (bottom of every email)<input name="mailingAddress" defaultValue={o.mailing_address} required style={input} /></label>
        <label style={lab}>Brand colour<input type="color" name="color" defaultValue={o.brand_color ?? '#1b2a4a'} style={{ width: 80, height: 44, border: 0 }} /></label>
        <label style={{ display: 'flex', gap: 10 }}><input type="checkbox" name="canPhoto" defaultChecked={o.agents_can_add_photo} /> Agents can add their own photo</label>
        <label style={{ display: 'flex', gap: 10 }}><input type="checkbox" name="canColor" defaultChecked={o.agents_can_change_color} /> Agents can change the colour</label>
        {e ? <p role="alert" style={{ margin: 0, color: '#a3122e' }}>Check the name and address.</p> : null}
        {saved ? <p role="status" style={{ margin: 0, color: '#0b5e41' }}>Saved for every agent ✓</p> : null}
        <button style={{ minHeight: 56, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer' }}>Save for all agents</button>
      </form>
    </main>
  );
}
