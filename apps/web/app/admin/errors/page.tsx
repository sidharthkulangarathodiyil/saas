import { revalidatePath } from 'next/cache';
import { adminDb, audit, requireStaff } from '@/lib/admin';
import { Shell, Stat, Table } from '../ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

async function resolve(form: FormData) {
  'use server';
  const s = await requireStaff('support');
  const fp = String(form.get('fp'));
  await adminDb().query('update error_groups set resolved_at = now() where fingerprint = $1', [fp]);
  await audit(s, 'error.resolved', null, { fingerprint: fp });
  revalidatePath('/admin/errors');
}

export default async function Errors({ searchParams }: { searchParams: Promise<{ show?: string; fp?: string }> }) {
  const s = await requireStaff();
  const { show = 'open', fp } = await searchParams;
  const db = adminDb();
  const [k, rows, one] = await Promise.all([
    db.query<{ open: string; new_24h: string; events_24h: string }>(`select count(*) filter (where resolved_at is null) as open,
      count(*) filter (where first_seen > now() - interval '24 hours') as new_24h,
      coalesce(sum(count) filter (where last_seen > now() - interval '24 hours'), 0) as events_24h from error_groups`),
    db.query<{ fingerprint: string; source: string; name: string; message: string; where_: string | null; count: string; first_seen: string; last_seen: string; resolved_at: string | null }>(
      `select fingerprint, source, name, message, where_, count, first_seen::text, last_seen::text, resolved_at::text from error_groups
       where ($1 = 'all' or ($1 = 'open' and resolved_at is null) or ($1 = 'web' and source = 'web' and resolved_at is null) or ($1 = 'worker' and source = 'worker' and resolved_at is null))
       order by last_seen desc limit 200`, [show]),
    fp ? db.query<{ last_stack: string | null; last_context: unknown; message: string; where_: string | null }>('select last_stack, last_context, message, where_ from error_groups where fingerprint = $1', [fp]) : null,
  ]);
  const c = k.rows[0]!, d = one?.rows[0];
  const ago = (t: string) => { const m = Math.round((Date.now() - new Date(t).getTime()) / 60000); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  return (
    <Shell title="Errors" sub="Every error from the website and the background worker, grouped. Secrets and emails are removed before saving.">
      <div className="grid grid-cols-3 gap-4"><Stat label="Open error types" value={c.open} tone={Number(c.open) ? 'warning' : 'success'} /><Stat label="New types, 24h" value={c.new_24h} tone={Number(c.new_24h) ? 'danger' : undefined} /><Stat label="Error events, 24h" value={Number(c.events_24h).toLocaleString('en-CA')} /></div>
      <nav className="flex gap-4 text-[15px] font-medium">{[['open', 'Open'], ['web', 'Website'], ['worker', 'Worker'], ['all', 'All, incl. resolved']].map(([v, l]) =>
        <a key={v} href={`?show=${v}`} className={show === v ? 'text-foreground' : 'text-violet'}>{l}</a>)}</nav>
      {d ? (
        <section className="grid gap-2 rounded-xl bg-foreground p-5 text-[13px] text-background">
          <div className="text-[15px] font-semibold">{d.message}</div><div className="opacity-70">{d.where_}</div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap">{d.last_stack}</pre>
          <pre className="whitespace-pre-wrap opacity-80">{JSON.stringify(d.last_context, null, 2)}</pre>
        </section>) : null}
      <Table head={['Error', 'Where', 'Count', 'Last seen', 'First seen', '']}>
        {rows.rows.map((r) => (
          <tr key={r.fingerprint}>
            <td><a href={`?show=${show}&fp=${r.fingerprint}`} className="font-medium hover:underline">{r.name}: {r.message.slice(0, 110)}</a>
              <div className="mt-1 flex gap-1.5"><Badge>{r.source === 'web' ? 'Website' : 'Worker'}</Badge>{r.resolved_at ? <Badge tone="success">Resolved</Badge> : null}</div></td>
            <td className="max-w-[220px] truncate text-[13px] text-muted-foreground">{r.where_}</td>
            <td className="font-semibold">{Number(r.count).toLocaleString('en-CA')}</td>
            <td>{ago(r.last_seen)}</td><td className="text-muted-foreground">{ago(r.first_seen)}</td>
            <td>{!r.resolved_at && s.role !== 'readonly' ? <form action={resolve}><input type="hidden" name="fp" value={r.fingerprint} /><Button size="sm">Mark fixed</Button></form> : null}</td>
          </tr>))}
      </Table>
      {!rows.rows.length ? <p className="text-muted-foreground">No errors here. 🎉</p> : null}
      <p className="text-[13px] text-muted-foreground">A fixed error that happens again reopens by itself. For raw container logs on the server: <code>keyline logs web</code> or <code>keyline logs worker</code>.</p>
    </Shell>
  );
}
