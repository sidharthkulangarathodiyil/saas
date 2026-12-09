import { revalidatePath } from 'next/cache';
import { adminDb, audit, requireStaff } from '@/lib/admin';
import { Shell, Table } from '../ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

async function clearError(form: FormData) {
  'use server';
  const s = await requireStaff('support');
  const feed = String(form.get('feed')), board = String(form.get('board'));
  await adminDb().query('update feed_sync_state set last_error = null where feed = $1 and board = $2', [feed, board]);
  await audit(s, 'feed.error_cleared', null, { feed, board });
  revalidatePath('/admin/feeds');
}

export default async function Feeds() {
  const s = await requireStaff();
  const db = adminDb();
  const [feeds, counts] = await Promise.all([
    db.query<{ feed: string; board: string; modified_since: string; last_run_at: string | null; last_error: string | null; records_total: string }>(
      `select feed::text, board, modified_since::text, last_run_at::text, last_error, records_total from feed_sync_state order by feed`),
    db.query<{ active: string; sold_90: string; leases: string; newest: string | null }>(
      `select count(*) filter (where status = 'active') as active,
              count(*) filter (where status = 'sold' and closing_date > current_date - 90) as sold_90,
              count(*) filter (where transaction_type = 'lease') as leases, max(modified_at)::text as newest from listings`),
  ]);
  const c = counts.rows[0]!;
  return (
    <Shell title="Data feeds" sub={`${Number(c.active).toLocaleString('en-CA')} active listings · ${Number(c.sold_90).toLocaleString('en-CA')} sold in 90 days · ${Number(c.leases).toLocaleString('en-CA')} leases (excluded from values) · newest change ${c.newest?.slice(0, 16) ?? '—'}`}>
      <Table head={['Feed', 'Synced up to', 'Last run', 'Records', 'Status', '']}>
        {feeds.rows.map((f) => {
          const age = f.last_run_at ? Math.round((Date.now() - new Date(f.last_run_at).getTime()) / 60000) : null;
          return (
            <tr key={f.feed + f.board}>
              <td className="font-medium uppercase">{f.feed} · {f.board}</td><td>{f.modified_since.slice(0, 16)}</td>
              <td>{age === null ? 'Never' : `${age} min ago`}</td><td>{Number(f.records_total).toLocaleString('en-CA')}</td>
              <td>{f.last_error ? <Badge tone="danger" title={f.last_error}>Error</Badge> : age !== null && age > 45 ? <Badge tone="warning">Late</Badge> : <Badge tone="success">OK</Badge>}
                {f.last_error ? <div className="mt-1 max-w-sm text-[13px] text-destructive">{f.last_error.slice(0, 160)}</div> : null}</td>
              <td>{f.last_error && s.role !== 'readonly' ? <form action={clearError}><input type="hidden" name="feed" value={f.feed} /><input type="hidden" name="board" value={f.board} /><Button size="sm">Clear error</Button></form> : null}</td>
            </tr>);
        })}
      </Table>
      {!feeds.rows.length ? <p className="text-muted-foreground">No feed has run yet. Add PROPTX_VOW_TOKEN to the server settings and restart.</p> : null}
    </Shell>
  );
}
