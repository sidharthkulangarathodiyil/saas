/**
 * Renewal timeline: assigned clients whose mortgage term ends in the next 24 months, grouped by month.
 * Dates come from @keyline/core estimateNextRenewal; a confirmed date always wins over the estimate.
 */
import { estimateNextRenewal, toISODate, type Confidence } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page, Empty } from '@/components/keyline/page';
import { Card, CardRow } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Row {
  contact_id: string; first_name: string | null; last_name: string | null; address_line: string | null; city: string | null;
  closing_date: string | null; refinance_date: string | null; confirmed_renewal_date: string | null; term_months: number | null;
}

const CONFIDENCE: Record<Confidence, { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  high: { label: 'Confirmed', tone: 'success' }, medium: { label: 'Likely', tone: 'neutral' }, low: { label: 'Rough guess', tone: 'warning' }, none: { label: 'Unknown', tone: 'neutral' },
};
const monthLabel = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export async function RenewalTimeline() {
  const actor = await requireActor();
  const book = actor.role === 'assistant' && actor.worksForUserId ? actor.worksForUserId : actor.userId;
  const asOf = toISODate(new Date());

  const rows = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select c.id as contact_id, c.first_name, c.last_name, p.address_line, p.city,
            o.closing_date::text, mp.refinance_date::text, mp.confirmed_renewal_date::text, mp.term_months
     from ownerships o
     join contacts c on c.id = o.contact_id
     join properties p on p.id = o.property_id
     left join mortgage_profiles mp on mp.ownership_id = o.id
     where o.ended_at is null and c.status = 'active' and c.merged_into is null and c.assigned_user_id = $1
       and (o.closing_date is not null or mp.confirmed_renewal_date is not null)
     limit 5000`, [book])).rows);

  const byMonth = new Map<string, { row: Row; confidence: Confidence; windowStart: string | null; windowEnd: string | null }[]>();
  for (const r of rows) {
    const e = estimateNextRenewal({ asOf, closingDate: r.closing_date, refinanceDate: r.refinance_date, confirmedRenewalDate: r.confirmed_renewal_date, termMonths: r.term_months });
    if (!e.renewalMonth || e.monthsUntil === null || e.monthsUntil < 0 || e.monthsUntil > 24) continue;
    const list = byMonth.get(e.renewalMonth) ?? [];
    list.push({ row: r, confidence: e.confidence, windowStart: e.windowStart, windowEnd: e.windowEnd });
    byMonth.set(e.renewalMonth, list);
  }
  const months = [...byMonth.keys()].sort();
  const total = months.reduce((n, m) => n + byMonth.get(m)!.length, 0);

  return (
    <Page title="Renewals" subtitle={total ? `${total} ${total === 1 ? 'client' : 'clients'} with a mortgage ending in the next 2 years.` : undefined}
      actions={<Button asChild variant="secondary" size="md"><a href="/consent">Who can I contact?</a></Button>}>
      {total === 0 ? (
        <Empty art="chart" title="No renewals in sight" line="Add past clients with their closing dates and Keyline will line up who renews when." action={<Button asChild variant="primary"><a href="/people/import">Add people</a></Button>} />
      ) : months.map((m) => (
        <Card key={m} className="px-6 py-3">
          <h2 className="pt-3 text-lg font-semibold">{monthLabel(m)}</h2>
          {byMonth.get(m)!.map(({ row, confidence, windowStart, windowEnd }) => (
            <CardRow key={`${row.contact_id}-${row.closing_date}`}>
              <a href={`/contacts/${row.contact_id}`} className="grid gap-0.5 hover:underline">
                <span className="font-medium">{[row.first_name, row.last_name].filter(Boolean).join(' ') || 'Someone'}</span>
                <span className="text-[15px] text-muted-foreground">
                  {[row.address_line, row.city].filter(Boolean).join(', ')}
                  {windowStart && windowEnd && windowStart !== windowEnd ? ` · could be ${monthLabel(windowStart)} to ${monthLabel(windowEnd)}` : ''}
                </span>
              </a>
              <Badge tone={CONFIDENCE[confidence].tone}>{CONFIDENCE[confidence].label}</Badge>
            </CardRow>
          ))}
        </Card>
      ))}
    </Page>
  );
}
