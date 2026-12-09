/** People: search, filter, and duplicate suggestions. */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

export default async function People({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const a = await requireActor();
  const { q = '' } = await searchParams;
  const book = a.role === 'assistant' && a.worksForUserId ? a.worksForUserId : a.userId;
  const { rows, dupes } = await withOrg(a.orgId, async (tx) => {
    const term = `%${q.trim().toLowerCase().replace(/[%_]/g, '')}%`;
    const r = await tx.query<{ id: string; name: string; email: string | null; address: string | null }>(
      `select c.id, coalesce(nullif(trim(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'')), ''), c.email, 'Unnamed') as name, c.email,
              (select p.address_line from ownerships o join properties p on p.id = o.property_id where o.contact_id = c.id and o.ended_at is null limit 1) as address
       from contacts c where c.assigned_user_id = $1 and c.status = 'active' and c.merged_into is null
         and ($2 = '%%' or lower(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'') || ' ' || coalesce(c.email,'') || ' ' || coalesce(c.mobile_e164,'')) like $2)
       order by c.first_name nulls last limit 200`, [book, term]);
    const d = await tx.query<{ a: string; b: string; an: string; bn: string }>(
      `select x.id as a, y.id as b, coalesce(x.first_name, x.email) as an, coalesce(y.first_name, y.email) as bn
       from contacts x join contacts y on x.id < y.id and x.assigned_user_id = y.assigned_user_id and x.org_id = y.org_id
       where x.assigned_user_id = $1 and x.status = 'active' and y.status = 'active' and x.merged_into is null and y.merged_into is null
         and x.mobile_e164 is not null and x.mobile_e164 = y.mobile_e164 limit 10`, [book]);
    return { rows: r.rows, dupes: d.rows };
  });
  return (
    <main style={{ maxWidth: 860, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 18 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 32 }}>People</h1>
        <a href="/people/import" style={{ minHeight: 48, padding: '0 18px', borderRadius: 14, background: '#d1006f', color: '#fff', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Import</a>
      </header>
      <form><input name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search people" style={{ width: '100%', boxSizing: 'border-box', font: '400 16px Poppins, sans-serif', padding: '14px 16px', borderRadius: 14, border: '1.5px solid #e6e1f0' }} /></form>
      {dupes.map((d) => <a key={d.a + d.b} href={`/people/merge?a=${d.a}&b=${d.b}`} style={{ background: '#f3efff', borderRadius: 16, padding: '12px 16px', color: '#14121f', textDecoration: 'none' }}>{d.an} and {d.bn} may be the same person. Review →</a>)}
      <section style={{ background: '#fff', borderRadius: 24, padding: '4px 20px', boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
        {rows.length ? rows.map((r) => (
          <a key={r.id} href={`/contacts/${r.id}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '14px 4px', borderBottom: '1px solid #efebf8', color: '#14121f', textDecoration: 'none' }}>
            <span style={{ fontWeight: 500 }}>{r.name}</span><span style={{ color: '#5c5870' }}>{r.address ?? r.email ?? ''}</span></a>
        )) : <p style={{ color: '#5c5870' }}>{q ? 'Nobody matches.' : 'No people yet. Import your past clients to start.'}</p>}
      </section>
    </main>
  );
}
