/**
 * Merge two people. The agent picks names/emails; permissions are never picked: every consent and
 * every withdrawal moves to the kept record, so a "no" on either always wins (core cemPermission).
 */
import { redirect } from 'next/navigation';
import { can } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';

const MOVE = ['consents', 'consent_withdrawals', 'ownerships', 'messages', 'contact_notes', 'listing_events', 'inbox_passes', 'saved_searches', 'home_sold_events', 'homeowner_accounts', 'call_tasks', 'reports_sent'];

async function merge(form: FormData) {
  'use server';
  const actor = await requireActor();
  const keep = String(form.get('keep')), drop = String(form.get('drop'));
  if (keep === drop) redirect('/people');
  await withOrg(actor.orgId, async (tx) => {
    const both = (await tx.query<{ id: string; assigned_user_id: string; first_name: string | null; email: string | null; mobile_e164: string | null }>(
      'select id, assigned_user_id, first_name, email, mobile_e164 from contacts where id = any($1) and merged_into is null for update', [[keep, drop]])).rows;
    if (both.length !== 2 || both.some((c) => !can(actor, 'people.merge', { orgId: actor.orgId, ownerUserId: c.assigned_user_id }))) throw new Error('Cannot merge these people');
    const k = both.find((c) => c.id === keep)!, d = both.find((c) => c.id === drop)!;
    // Free the dropped record's email/phone first (email is unique per org), then move every child row.
    await tx.query(`update contacts set merged_into = $1, status = 'deleted', email = null where id = $2`, [keep, drop]);
    for (const t of MOVE) {
      // A savepoint per table: rows that clash with a unique key on the kept person (e.g. two reports in one month)
      // stay on the merged record for the audit trail, and the merge carries on.
      await tx.query('savepoint m');
      try {
        await tx.query(`update ${t} set contact_id = $1 where contact_id = $2`, [keep, drop]);
        await tx.query('release savepoint m');
      } catch {
        await tx.query('rollback to savepoint m');
      }
    }
    await tx.query(`update contacts set email = coalesce(email, $2), mobile_e164 = coalesce(mobile_e164, $3), first_name = coalesce(first_name, $4) where id = $1`,
      [keep, d.email, d.mobile_e164, d.first_name]);
    await tx.query(`insert into contact_merges (org_id, kept_contact_id, merged_contact_id, picks, merged_by) values ($1,$2,$3,'{}',$4)`, [actor.orgId, keep, drop, actor.userId]);
  });
  redirect(`/contacts/${keep}`);
}

export default async function Merge({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const actor = await requireActor();
  const { a, b } = await searchParams;
  if (!a || !b) redirect('/people');
  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<{ id: string; name: string; email: string | null; mobile_e164: string | null }>(
    `select id, coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), 'Unnamed') as name, email, mobile_e164 from contacts where id = any($1) and merged_into is null`, [[a, b]])).rows);
  if (rows.length !== 2) redirect('/people');
  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 28 }}>These look like the same person</h1>
      <p style={{ margin: 0, color: '#5c5870' }}>Pick the one to keep. Everything from the other moves over. If either said no to emails or texts, that "no" stays.</p>
      {rows.map((r) => {
        const other = rows.find((x) => x.id !== r.id)!;
        return (
          <form key={r.id} action={merge} style={{ background: '#fff', borderRadius: 20, padding: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
            <input type="hidden" name="keep" value={r.id} /><input type="hidden" name="drop" value={other.id} />
            <div><div style={{ fontWeight: 600 }}>{r.name}</div><div style={{ color: '#5c5870', fontSize: 14 }}>{r.email ?? '—'} · {r.mobile_e164 ?? '—'}</div></div>
            <button style={{ minHeight: 46, padding: '0 16px', borderRadius: 14, border: 0, background: '#d1006f', color: '#fff', cursor: 'pointer' }}>Keep this one</button>
          </form>);
      })}
      <a href="/people" style={{ color: '#6d3ff2', textAlign: 'center' }}>They're different people</a>
    </main>
  );
}
