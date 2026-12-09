import { revalidatePath } from 'next/cache';
import { adminDb, audit, requireStaff } from '@/lib/admin';
import { Shell, Stat, Table } from '../ui';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

async function retry(form: FormData) {
  'use server';
  const s = await requireStaff('support');
  const all = form.get('all') === '1', id = String(form.get('id') ?? '');
  const r = all
    ? await adminDb().query(`update home_resolution_queue set status = 'pending', attempts = 0, last_error = null, updated_at = now() where status = 'failed'`)
    : await adminDb().query(`update home_resolution_queue set status = 'pending', attempts = 0, last_error = null, updated_at = now() where id = $1 and status = 'failed'`, [id]);
  await audit(s, 'jobs.retried', null, { all, id: all ? null : id, rows: r.rowCount });
  revalidatePath('/admin/jobs');
}

export default async function Jobs() {
  const s = await requireStaff();
  const db = adminDb();
  const [k, failed, cursors] = await Promise.all([
    db.query<Record<string, string>>(`select count(*) filter (where status = 'pending') as pending, count(*) filter (where status = 'failed') as failed,
      count(*) filter (where status = 'not_found') as not_found, count(*) filter (where status = 'needs_review') as review,
      count(*) filter (where status = 'done' and updated_at > now() - interval '24 hours') as done_24h from home_resolution_queue`),
    db.query<{ id: string; org: string; address_line: string; attempts: number; last_error: string | null; updated: string }>(
      `select q.id, o.name as org, q.address_line, q.attempts, q.last_error, q.updated_at::text as updated from home_resolution_queue q join organizations o on o.id = q.org_id
       where q.status = 'failed' order by q.updated_at desc limit 50`),
    db.query<{ job: string; position: string; updated_at: string }>(`select job, position, updated_at::text from job_cursors order by job`),
  ]);
  const c = k.rows[0]!;
  return (
    <Shell title="Jobs" sub="Address → home → value queue and background job progress."
      actions={Number(c.failed) && s.role !== 'readonly' ? <form action={retry}><input type="hidden" name="all" value="1" /><Button variant="dark">Retry all {c.failed} failed</Button></form> : null}>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Waiting" value={c.pending} /><Stat label="Done, 24h" value={c.done_24h} tone="success" />
        <Stat label="Needs review" value={c.review} /><Stat label="Address not found" value={c.not_found} />
        <Stat label="Failed" value={c.failed} tone={Number(c.failed) ? 'danger' : undefined} />
      </div>
      <Table head={['Account', 'Address', 'Tries', 'Error', 'When', '']}>
        {failed.rows.map((f) => (
          <tr key={f.id}><td>{f.org}</td><td>{f.address_line}</td><td>{f.attempts}</td>
            <td className="max-w-xs text-[13px] text-destructive">{(f.last_error ?? '').slice(0, 140)}</td><td className="text-muted-foreground">{f.updated.slice(0, 16)}</td>
            <td>{s.role !== 'readonly' ? <form action={retry}><input type="hidden" name="id" value={f.id} /><Button size="sm">Retry</Button></form> : null}</td></tr>))}
      </Table>
      <Table head={['Background job', 'Position', 'Last moved']}>
        {cursors.rows.map((j) => <tr key={j.job}><td>{j.job}</td><td>{j.position}</td><td className="text-muted-foreground">{j.updated_at.slice(0, 16)}</td></tr>)}
      </Table>
    </Shell>
  );
}
