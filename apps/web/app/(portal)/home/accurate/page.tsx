/** "Make it more accurate": one question at a time, biggest effect first, max 3 per visit (core nextQuestions). */
import { redirect } from 'next/navigation';
import { nextQuestions, type KnownFacts, type QuestionId } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';

const Q: Record<QuestionId, { text: string; options: [string, string][] }> = {
  homeType: { text: 'What kind of home is it?', options: [['detached', 'Detached'], ['semi', 'Semi'], ['town', 'Townhouse'], ['condo_apt', 'Condo']] },
  beds: { text: 'How many bedrooms?', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5+']] },
  baths: { text: 'How many bathrooms?', options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4+']] },
  basementFinished: { text: 'Is the basement finished?', options: [['true', 'Yes'], ['false', 'No']] },
  workSinceLastSale: { text: 'Any big work since you bought?', options: [['kitchen', 'New kitchen'], ['bathrooms', 'New bathrooms'], ['addition', 'Addition'], ['none', 'Nothing major']] },
  sqft: { text: 'Roughly how big, not counting the basement?', options: [['1200', 'Under 1,400 sq ft'], ['1600', '1,400–1,800'], ['2000', '1,800–2,200'], ['2600', 'Over 2,200']] },
};

async function load(orgId: string, contactId: string) {
  return withOrg(orgId, async (tx) => {
    const p = (await tx.query<{ id: string; property_type: string | null; beds: number | null; baths: string | null; sqft: number | null }>(
      `select p.id, p.property_type, p.beds, p.baths, p.sqft from ownerships o join properties p on p.id = o.property_id
       where o.contact_id = $1 and o.ended_at is null limit 1`, [contactId])).rows[0];
    if (!p) return null;
    const own = (await tx.query<{ key: QuestionId; value: unknown }>('select key, value from owner_facts where property_id = $1 and contact_id = $2', [p.id, contactId])).rows;
    const f: KnownFacts = {
      ...(p.property_type ? { homeType: (p.property_type === 'condo_apt' ? 'condo' : p.property_type) as KnownFacts['homeType'] } : {}),
      ...(p.beds != null ? { beds: p.beds } : {}), ...(p.baths != null ? { baths: Number(p.baths) } : {}), ...(p.sqft != null ? { sqft: p.sqft } : {}),
    };
    for (const o of own) (f as Record<string, unknown>)[o.key] = o.value;
    return { propertyId: p.id, facts: f, answered: own.length };
  });
}

async function answer(form: FormData) {
  'use server';
  const h = await requireHomeowner('/home/accurate');
  const key = String(form.get('key')) as QuestionId, raw = String(form.get('value'));
  if (!(key in Q) || !Q[key].options.some(([v]) => v === raw)) return;
  const value = key === 'beds' || key === 'baths' || key === 'sqft' ? Number(raw) : key === 'basementFinished' ? raw === 'true'
    : key === 'workSinceLastSale' ? (raw === 'none' ? [] : [raw]) : raw;
  await withOrg(h.orgId, async (tx) => {
    const p = (await tx.query<{ id: string }>(`select property_id as id from ownerships where contact_id = $1 and ended_at is null limit 1`, [h.contactId])).rows[0];
    if (!p) return;
    await tx.query(`insert into owner_facts (property_id, contact_id, org_id, key, value) values ($1,$2,$3,$4,$5)
      on conflict (property_id, contact_id, key) do update set value = excluded.value, updated_at = now()`, [p.id, h.contactId, h.orgId, key, JSON.stringify(value)]);
    // Re-value with the owner's facts (worker picks it up).
    await tx.query(`insert into home_resolution_queue (org_id, contact_id, address_line, status)
      select $1, $2, address_line, 'pending' from properties where id = $3`, [h.orgId, h.contactId, p.id]);
  });
  redirect('/home/accurate');
}

export default async function Accurate() {
  const h = await requireHomeowner('/home/accurate');
  const d = await load(h.orgId, h.contactId);
  if (!d) redirect('/home/add');
  const next = nextQuestions(d.facts, 0, 1)[0];
  return (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '40px 22px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 16 }}>
      <a href="/home" style={{ color: '#6d3ff2', textDecoration: 'none', fontWeight: 500 }}>← My home</a>
      {next ? (
        <form action={answer} style={{ display: 'grid', gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 26 }}>{Q[next].text}</h1>
          <input type="hidden" name="key" value={next} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {Q[next].options.map(([v, l]) => (
              <button key={v} name="value" value={v} style={{ minHeight: 52, borderRadius: 14, border: '1.5px solid #e6e1f0', background: '#fff', font: '500 15px Poppins, sans-serif', cursor: 'pointer' }}>{l}</button>))}
          </div>
          <p style={{ margin: 0, color: '#5c5870', fontSize: 14 }}>Your answers update your value and go to your agent.</p>
        </form>
      ) : (<><h1 style={{ margin: 0, fontSize: 26 }}>All done ✓</h1><p style={{ color: '#5c5870' }}>Your value updates within a few minutes.</p><a href="/home" style={{ color: '#6d3ff2' }}>Back to my home</a></>)}
    </main>
  );
}
