/**
 * Equity: each client's home value range and, where we have one, an equity range.
 * Ranges only, never one number; the estimate comes from @keyline/core estimateEquity (stored in equity_estimates).
 */
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page, Empty } from '@/components/keyline/page';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Row {
  contact_id: string; first_name: string | null; last_name: string | null; address_line: string; unit: string | null; city: string;
  v_low: string | null; v_high: string | null; v_as_of: string | null;
  e_low: string | null; e_high: string | null; e_conf: 'high' | 'medium' | 'low' | 'none' | null;
}

const money = (n: string) => '$' + (Math.round(Number(n) / 1000) * 1000).toLocaleString('en-CA');
const range = (lo: string, hi: string) => `${money(lo)} to ${money(hi)}`;

export default async function EquityPage() {
  const actor = await requireActor();
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;

  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select c.id as contact_id, c.first_name, c.last_name, p.address_line, p.unit, p.city,
            v.low as v_low, v.high as v_high, v.as_of::text as v_as_of,
            e.equity_low as e_low, e.equity_high as e_high, e.confidence::text as e_conf
     from ownerships o
     join contacts c on c.id = o.contact_id
     join properties p on p.id = o.property_id
     left join lateral (select low, high, as_of from valuations where property_id = p.id order by as_of desc limit 1) v on true
     left join lateral (select equity_low, equity_high, confidence from equity_estimates where ownership_id = o.id order by as_of desc limit 1) e on true
     where o.ended_at is null and c.status = 'active' and c.merged_into is null and c.assigned_user_id = $1
       and (v.low is not null or e.equity_low is not null)
     order by e.equity_high desc nulls last, v.high desc nulls last
     limit 200`, [book])).rows);

  return (
    <Page title="Equity" subtitle={rows.length ? 'How much of each home your clients likely own. These are ranges, not appraisals.' : undefined}>
      {rows.length === 0 ? (
        <Empty art="home-coin" title="No home values yet" line="Once your clients' homes have a value, you'll see how much equity they likely have here." action={<Button asChild variant="primary"><a href="/people">See your people</a></Button>} />
      ) : rows.map((r) => (
        <Card key={`${r.contact_id}-${r.address_line}-${r.unit ?? ''}`} className="grid gap-3 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <a href={`/contacts/${r.contact_id}`} className="grid gap-0.5 hover:underline">
              <span className="text-lg font-semibold">{[r.first_name, r.last_name].filter(Boolean).join(' ') || 'Someone'}</span>
              <span className="text-[15px] text-muted-foreground">{r.unit ? `${r.unit}-` : ''}{r.address_line}, {r.city}</span>
            </a>
            {r.e_conf ? <Badge tone={r.e_conf === 'low' ? 'warning' : 'neutral'}>{r.e_conf === 'high' ? 'Confirmed balance' : r.e_conf === 'medium' ? 'Good estimate' : 'Rough estimate'}</Badge> : null}
          </div>
          {r.e_low && r.e_high ? (
            <p className="text-base">Probably owns <strong className="font-semibold">{range(r.e_low, r.e_high)}</strong> of the home.</p>
          ) : <p className="text-muted-foreground">Not enough mortgage information to estimate equity yet.</p>}
          {r.v_low && r.v_high ? (
            <p className="text-[15px] text-muted-foreground">Home likely worth {range(r.v_low, r.v_high)}{r.v_as_of ? `, as of ${r.v_as_of}` : ''}.</p>
          ) : null}
        </Card>
      ))}
    </Page>
  );
}
