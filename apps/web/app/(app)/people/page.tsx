/** People: search, filter, and duplicate suggestions. */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Search, Upload, GitMerge, ChevronRight } from 'lucide-react';
import { Page, Empty } from '@/components/keyline/page';
import { Stagger } from '@/components/keyline/motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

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
    <Page title="Clients" subtitle={`${rows.length}${rows.length === 200 ? '+' : ''} in your book`} width="lg"
      actions={<Button asChild variant="primary"><a href="/people/import"><Upload />Import</a></Button>}>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer font-medium">Client tools</summary>
        <nav aria-label="Client tools" className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground">
          {([['/people/matching','Home matches'],['/valuations','Valuations'],['/equity','Equity'],['/consent','Permissions'],['/mail','Mail'],['/send/print','Print materials']] as const).map(([href,label])=>
            <a key={href} href={href} className="underline underline-offset-4 hover:text-foreground">{label}</a>)}
        </nav>
      </details>
      <form className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search people" className="pl-12" />

      </form>
      {dupes.length ? (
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
                <ChevronRight className="size-5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </a>
            ))}
          </Stagger>
        </Card>
      ) : (
        <Empty art="map-pin" title={q ? 'Nobody matches' : 'No people yet'} line={q ? 'Try a different name, email or phone number.' : 'Import your past clients to start.'}
          action={q ? undefined : <Button asChild variant="primary"><a href="/people/import">Import clients</a></Button>} />
      )}
    </Page>
  );
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
