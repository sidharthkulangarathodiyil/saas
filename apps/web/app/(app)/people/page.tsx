/** People: search, filter, and duplicate suggestions. */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Search, Upload, GitMerge, ChevronRight } from 'lucide-react';
import { Page, Empty } from '@/components/keyline/page';
import { Stagger } from '@/components/keyline/motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default async function People({ searchParams }: { searchParams: Promise<{ q?: string; homes?: string }> }) {
  const a = await requireActor();
  const { q = '', homes } = await searchParams;
  const review = homes === 'review';
  const book = a.role === 'assistant' && a.worksForUserId ? a.worksForUserId : a.userId;
  const { rows, dupes } = await withOrg(a.orgId, async (tx) => {
    const term = `%${q.trim().toLowerCase().replace(/[%_]/g, '')}%`;
    const r = await tx.query<{ id: string; name: string; email: string | null; address: string | null; match_status: string | null }>(
      `select c.id, coalesce(nullif(trim(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'')), ''), c.email, 'Unnamed') as name, c.email,
              (select p.address_line from ownerships o join properties p on p.id = o.property_id where o.org_id = c.org_id and o.contact_id = c.id and o.ended_at is null limit 1) as address, latest.status as match_status
       from contacts c left join lateral (
         select q.status from home_resolution_queue q where q.contact_id=c.id and q.org_id=c.org_id order by q.created_at desc,q.id desc limit 1
       ) latest on true where c.assigned_user_id = $1 and c.status = 'active' and c.merged_into is null
         and ($2 = '%%' or lower(coalesce(c.first_name,'') || ' ' || coalesce(c.last_name,'') || ' ' || coalesce(c.email,'') || ' ' || coalesce(c.mobile_e164,'')) like $2)
         and (not $3::boolean or latest.status in ('needs_review','not_found','failed')
           or (latest.status is distinct from 'pending' and not exists (
             select 1 from ownerships o where o.org_id=c.org_id and o.contact_id=c.id and o.ended_at is null)))
       order by c.first_name nulls last limit 200`, [book, term, review]);
    const d = await tx.query<{ a: string; b: string; an: string; bn: string }>(
      `select x.id as a, y.id as b, coalesce(x.first_name, x.email) as an, coalesce(y.first_name, y.email) as bn
       from contacts x join contacts y on x.id < y.id and x.assigned_user_id = y.assigned_user_id and x.org_id = y.org_id
       where x.assigned_user_id = $1 and x.status = 'active' and y.status = 'active' and x.merged_into is null and y.merged_into is null
         and x.mobile_e164 is not null and x.mobile_e164 = y.mobile_e164 limit 10`, [book]);
    return { rows: r.rows, dupes: d.rows };
  });
  return (
    <Page title={review ? "Home matches to review" : "People"} subtitle={`${rows.length}${rows.length === 200 ? '+' : ''} in your book`} width="lg"
      actions={<Button asChild variant="primary"><a href="/people/import"><Upload />Import</a></Button>}>
      {review && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <a href="/today/setup" className="underline underline-offset-4">Back to report setup</a>
        <a href="/people" className="underline underline-offset-4">Show all clients</a>
      </div>}
      <form className="relative">
        {review && <input type="hidden" name="homes" value="review"/>}
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search people" className="pl-12 pr-16" />
        <span className="kbd absolute right-3 top-1/2 -translate-y-1/2">⌘K</span>
      </form>
      {!review && dupes.length ? (
        <div className="grid gap-2">
          {dupes.map((d) => (
            <a key={d.a + d.b} href={`/people/merge?a=${d.a}&b=${d.b}`} className="flex items-center gap-3 rounded-lg bg-secondary px-4 py-3 text-[15px] transition-colors hover:bg-accent">
              <GitMerge className="size-5 text-violet" /><span className="flex-1">{d.an} and {d.bn} may be the same person.</span><span className="font-medium text-violet">Review →</span>
            </a>
          ))}
        </div>
      ) : null}
      {rows.length ? (
        <Card className="px-2 py-1">
          <Stagger>
            {rows.map((r) => (
              <a key={r.id} href={`/contacts/${r.id}`} className="group flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-violet">{initials(r.name)}</span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{r.address ?? r.email ?? ''}</span></span>
                {review && <span className="shrink-0 text-xs text-muted-foreground">{r.match_status === 'needs_review' ? 'Uncertain match' : r.match_status === 'not_found' ? 'Address not found' : r.match_status === 'failed' ? 'Match failed' : 'No home linked'}</span>}
              <ChevronRight className="size-5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </a>
            ))}
          </Stagger>
        </Card>
      ) : (
        <Empty art="map-pin" title={q ? 'Nobody matches' : review ? 'No home matches waiting for review' : 'No people yet'} line={q ? 'Try a different name, email or phone number.' : review ? 'Check Report setup to see any matches still in progress.' : 'Import your past clients to start.'}
          action={q || review ? undefined : <Button asChild variant="primary"><a href="/people/import">Import clients</a></Button>} />
      )}
    </Page>
  );
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
