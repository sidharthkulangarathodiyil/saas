/** Homeowner's own report. Pending accounts see a waiting screen; sold data only once approved (VOW). */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool, withOrg } from '@keyline/db';
import { auth } from '@/lib/auth';

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-CA');

export default async function HomeownerHome() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in?next=/home');
  const acct = (await getPool().query<{ org_id: string; contact_id: string; status: string }>(
    'select org_id, contact_id, status from homeowner_accounts_for($1) order by status = $2 desc limit 1', [session.user.id, 'approved'])).rows[0];
  const shell = (children: React.ReactNode) => (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '40px 22px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 18 }}>{children}</main>);
  if (!acct) return shell(<><h1 style={{ margin: 0, fontSize: 28 }}>No home report yet</h1><p style={{ color: '#5c5870' }}>Open your agent's link to get started.</p></>);
  if (acct.status !== 'approved') return shell(<>
    <h1 style={{ margin: 0, fontSize: 28 }}>Almost there</h1>
    <p style={{ margin: 0, color: '#5c5870', fontSize: 16 }}>Your agent checks each new account, usually the same day. We'll email you when your report is ready.</p></>);

  const d = await withOrg(acct.org_id, async (tx) => (await tx.query<{ first_name: string | null; address_line: string | null; unit: string | null; city: string | null;
      low: string | null; mid: string | null; high: string | null; as_of: string | null; comps: number | null; agent: string | null }>(
    `select c.first_name, p.address_line, p.unit, p.city, v.low, v.mid, v.high, v.as_of::text, (v.inputs->>'compsUsed')::int as comps,
            (select coalesce(full_name, email) from users where id = c.assigned_user_id) as agent
     from contacts c left join ownerships o on o.contact_id = c.id and o.ended_at is null left join properties p on p.id = o.property_id
     left join lateral (select * from valuations where property_id = p.id order by as_of desc limit 1) v on true
     where c.id = $1 limit 1`, [acct.contact_id])).rows[0]);

  return shell(<>
    <p style={{ margin: 0, color: '#5c5870' }}>Hi {d?.first_name ?? 'there'}</p>
    {d?.address_line ? <>
      <h1 style={{ margin: 0, fontSize: 26 }}>{d.unit ? `${d.unit}-` : ''}{d.address_line}, {d.city}</h1>
      {d.low && d.high && d.mid ? (
        <section style={{ background: '#fff', borderRadius: 22, padding: 20, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
          <div style={{ color: '#5c5870', fontSize: 13 }}>Likely worth</div>
          <div style={{ fontSize: 28, fontWeight: 600 }}>{money(Number(d.low))} – {money(Number(d.high))}</div>
          <div style={{ color: '#5c5870', fontSize: 13 }}>Most likely about {money(Number(d.mid))}. Based on {d.comps ?? 'several'} similar homes sold nearby, {d.as_of}. Not an appraisal.</div>
        </section>
      ) : <p style={{ color: '#5c5870' }}>Answer 3 quick questions and we'll work out your value.</p>}
      <a href="/home/accurate" style={{ minHeight: 54, borderRadius: 16, border: '1.5px solid #e6e1f0', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', color: '#14121f', fontWeight: 500 }}>Make it more accurate</a>
    </> : <><h1 style={{ margin: 0, fontSize: 26 }}>Which home is yours?</h1><a href="/home/add" style={{ color: '#6d3ff2' }}>Add my home</a></>}
    <a href="/home/search" style={{ color: '#6d3ff2', fontWeight: 500 }}>Search homes for sale</a>
    <p style={{ margin: 0, fontSize: 14 }}>Questions? <a href="/home/ask" style={{ color: '#6d3ff2' }}>Ask {d?.agent ?? 'your agent'}</a></p>
  </>);
}
