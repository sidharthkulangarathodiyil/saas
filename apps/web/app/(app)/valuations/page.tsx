/** Valuations: every home value the agent has prepared, newest first. */
import { Plus, Calculator } from 'lucide-react';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page, Empty } from '@/components/keyline/page';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export const dynamic = 'force-dynamic';

interface Row { id: string; address_line: string; unit: string | null; city: string; name: string | null; mid: string | null; low: string | null; high: string | null;
  status: string; comps: number; created_at: string }

const k = (n: number) => n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : `$${Math.round(n / 1000)}K`;

export default async function ValuationsPage() {
  const actor = await requireActor();
  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select v.id, v.address_line, v.unit, v.city, trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')) as name, v.mid, v.low, v.high, v.status,
            (select count(*) from jsonb_array_elements(v.comps) e where (e->>'selected')::boolean)::int as comps,
            to_char(v.created_at, 'Mon DD') as created_at
     from valuation_reports v left join contacts c on c.id = v.contact_id
     where v.user_id = $1 order by v.created_at desc limit 200`, [actor.userId])).rows);

  return (
    <Page title="Valuations" subtitle="A home value with the recent sales behind it, ready in seconds and easy to send."
      actions={<Button asChild variant="primary"><a href="/valuations/new"><Plus />New valuation</a></Button>}>
      {rows.length ? (
        <div className="overflow-hidden rounded-xl bg-card shadow-card">
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id}>
                <a href={`/valuations/${r.id}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-muted">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted"><Calculator className="size-4" strokeWidth={1.75} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.unit ? `${r.unit} - ` : ''}{r.address_line}<span className="font-normal text-muted-foreground">, {r.city}</span></span>
                    <span className="block truncate text-sm text-muted-foreground">{r.name || 'No client'} · {r.comps} {r.comps === 1 ? 'sale' : 'sales'} · {r.created_at}</span>
                  </span>
                  {r.mid && r.low && r.high
                    ? <span className="text-right"><span className="block font-semibold">{k(Number(r.mid))}</span><span className="block text-[13px] text-muted-foreground">{k(Number(r.low))}–{k(Number(r.high))}</span></span>
                    : <Badge tone="warning">Needs sales</Badge>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Empty art="home-coin" title="No valuations yet"
          line="Pick a client's home and Keyline finds the recent sales nearby, works out the value and explains every comparable."
          action={<Button asChild variant="primary"><a href="/valuations/new"><Plus />New valuation</a></Button>} />
      )}
    </Page>
  );
}
