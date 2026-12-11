/** A valuation report: the value with its range, the comparable sales behind it (each with why), and the agent's edits. */
import { notFound } from 'next/navigation';
import { withOrg } from '@keyline/db';
import { compStrength } from '@keyline/core';
import { BedDouble, Bath, Ruler, MapPin, Sparkles, UserRound, Mail, Plus, X, RefreshCw, Info, Database } from 'lucide-react';
import { requireActor } from '@/lib/session';
import { TYPE_LABEL, type Comp, type Subject } from '@/lib/valuation';
import { Money, RangeBar, Stagger } from '@/components/keyline/motion';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { keepValue, recalculate, toggleComp } from '../actions';
import { PrintButton } from './print-button';

export const dynamic = 'force-dynamic';

interface Row {
  id: string; contact_id: string | null; name: string | null; address_line: string; unit: string | null; city: string; postal_code: string | null;
  subject: Subject; comps: Comp[]; low: string | null; mid: string | null; high: string | null; confidence: string | null;
  stale: boolean; status: string; created_at: string; updated_at: string;
}

const money = (n: number) => n.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
const soldOn = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-CA', { month: 'short', year: 'numeric' });

export default async function ValuationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const actor = await requireActor();
  const r = await withOrg(actor.orgId, async (tx) => (await tx.query<Row>(
    `select v.id, v.contact_id, trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')) as name, v.address_line, v.unit, v.city, v.postal_code,
            v.subject, v.comps, v.low, v.mid, v.high, v.confidence, v.stale, v.status, v.created_at::text, v.updated_at::text
     from valuation_reports v left join contacts c on c.id = v.contact_id where v.id = $1`, [id])).rows[0]);
  if (!r) notFound();

  const s = r.subject;
  const selected = r.comps.filter((c) => c.selected);
  const others = r.comps.filter((c) => !c.selected).sort((a, b) => a.km - b.km).slice(0, 12);
  const counted = selected.filter((c) => c.counted);
  const best = Math.max(...counted.map((c) => c.weight), 0);
  const conf = r.confidence ? Number(r.confidence) : 0;
  const confLabel = conf >= 0.7 ? 'High' : conf >= 0.45 ? 'Medium' : 'Low';
  const maxKm = counted.length ? Math.max(...counted.map((c) => c.km)) : 0;
  const maxMonths = counted.length ? Math.max(...counted.map((c) => c.months)) : 0;
  const first = r.name?.split(' ')[0] || null;
  const address = `${r.unit ? `${r.unit} - ` : ''}${r.address_line}`;
  const made = new Date(r.created_at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <main className="kl-rise mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 md:px-6 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <a href="/valuations" className="text-sm text-muted-foreground hover:text-foreground print:hidden">← Valuations</a>
          <h1 className="text-2xl font-semibold tracking-tight">{address}</h1>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span>{[r.city, 'ON', r.postal_code].filter(Boolean).join(', ')}</span><span aria-hidden>·</span>
            {r.contact_id ? <><a href={`/contacts/${r.contact_id}`} className="inline-flex items-center gap-1 hover:text-foreground"><UserRound className="size-3.5" />{r.name}</a><span aria-hidden>·</span></> : null}
            <span>{made}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <PrintButton />
          {r.contact_id && r.mid ? (
            <a href={`/contacts/${r.contact_id}?do=email&valuation=${r.id}`} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover">
              <Mail className="size-4" />Send to {first}</a>
          ) : null}
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid content-start gap-6">
          {/* The value */}
          {r.mid && r.low && r.high ? (
            <div className="grid gap-5 rounded-xl bg-card p-6 shadow-card">
              {r.stale ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3 print:hidden">
                  <p className="flex items-center gap-2 text-sm"><Info className="size-4 shrink-0" />You changed the comparables. Work the value out again?</p>
                  <div className="flex gap-2">
                    <form action={keepValue.bind(null, r.id)}><button className="h-9 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-card hover:text-foreground">Keep current value</button></form>
                    <form action={recalculate.bind(null, r.id)}><button className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary-hover"><RefreshCw className="size-4" />Recalculate</button></form>
                  </div>
                </div>
              ) : null}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="grid gap-1">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Estimated value</span>
                  <Money value={Number(r.mid)} className="text-4xl font-semibold tracking-tight" />
                </div>
                <Badge tone={conf >= 0.7 ? 'success' : conf >= 0.45 ? 'warning' : 'neutral'}>{confLabel} confidence</Badge>
              </div>
              <div>
                <RangeBar low={Number(r.low)} mid={Number(r.mid)} high={Number(r.high)} />
                <div className="mt-2 flex justify-between text-sm text-muted-foreground"><span>{money(Number(r.low))}</span><span>{money(Number(r.high))}</span></div>
              </div>
              <p className="text-sm text-muted-foreground">
                From {counted.length} {counted.length === 1 ? 'sale' : 'sales'} of {TYPE_LABEL[s.propertyType].toLowerCase()} homes within {maxKm.toFixed(1)} km, sold in the last {Math.max(1, maxMonths)} {maxMonths === 1 ? 'month' : 'months'}.
                Prices are adjusted for size{s.sqft ? '' : ' where known'} and weighted toward the closest, newest and most alike.
              </p>
            </div>
          ) : (
            <div className="grid justify-items-start gap-3 rounded-xl bg-card p-6 shadow-card">
              <span className="grid size-11 place-items-center rounded-lg bg-muted"><Database className="size-5" strokeWidth={1.75} /></span>
              <h2 className="text-lg font-semibold">Not enough recent sales to value this home</h2>
              <p className="max-w-xl text-[15px] text-muted-foreground">
                {r.comps.length
                  ? 'There are a few sales nearby, but not enough like this home. Add some from the list below and recalculate, or widen the details.'
                  : 'Keyline needs recent sold homes for this area. Board sold data appears once your brokerage’s data agreement is approved, then valuations work everywhere in your board’s area.'}
              </p>
              <a href="/valuations/new" className="text-sm font-medium underline-offset-4 hover:underline">Start another valuation</a>
            </div>
          )}

          {/* Comparables */}
          {selected.length ? (
            <div className="grid gap-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-lg font-semibold">Comparable sales</h2>
                <span className="text-sm text-muted-foreground">{selected.length} selected</span>
              </div>
              <Stagger className="grid gap-4 sm:grid-cols-2">
                {selected.map((c) => {
                  const st = c.counted ? compStrength(c.weight, best || 1) : null;
                  return (
                    <article key={c.listingId} className="grid gap-3 rounded-xl bg-card p-4 shadow-card">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xl font-semibold tracking-tight">{money(c.soldPrice)}</p>
                          <p className="text-sm font-medium">{c.address}</p>
                          <p className="text-[13px] text-muted-foreground">{c.city ?? ''}</p>
                        </div>
                        <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-xs font-medium">Sold {soldOn(c.closingDate)}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                        {c.beds != null ? <span className="inline-flex items-center gap-1"><BedDouble className="size-3.5" />{c.beds} bd</span> : null}
                        {c.baths != null ? <span className="inline-flex items-center gap-1"><Bath className="size-3.5" />{c.baths} ba</span> : null}
                        {c.sqft ? <span className="inline-flex items-center gap-1"><Ruler className="size-3.5" />{c.sqft.toLocaleString('en-CA')} sq ft</span> : null}
                        <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{c.km.toFixed(1)} km</span>
                      </div>
                      <p className="rounded-md bg-muted px-3 py-2 text-[13px] leading-relaxed">{c.why}</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-1.5">
                          {c.by === 'agent'
                            ? <Badge><UserRound className="size-3" />Added by you</Badge>
                            : <Badge><Sparkles className="size-3" />Picked by Keyline</Badge>}
                          {st ? <Badge tone={st === 'strong' ? 'success' : 'neutral'}>{st === 'strong' ? 'Strong match' : st === 'good' ? 'Good match' : 'Weaker match'}</Badge> : null}
                          {!c.counted && !r.stale ? <Badge tone="warning">Too different to count</Badge> : null}
                        </span>
                        <form action={toggleComp.bind(null, r.id, c.listingId, false)} className="print:hidden">
                          <button aria-label={`Remove ${c.address}`} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><X className="size-4" />Remove</button>
                        </form>
                      </div>
                    </article>
                  );
                })}
              </Stagger>
            </div>
          ) : null}

          {/* Other sales to add */}
          {others.length ? (
            <div className="rounded-xl bg-card shadow-card print:hidden">
              <div className="border-b border-border px-5 py-4">
                <h2 className="font-semibold">Other sales nearby</h2>
                <p className="text-sm text-muted-foreground">Know a better match? Add it, then recalculate.</p>
              </div>
              <ul className="divide-y divide-border">
                {others.map((c) => (
                  <li key={c.listingId} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.address}<span className="font-normal text-muted-foreground">{c.city ? `, ${c.city}` : ''}</span></p>
                      <p className="truncate text-[13px] text-muted-foreground">{money(c.soldPrice)} · Sold {soldOn(c.closingDate)} · {c.km.toFixed(1)} km{c.beds != null ? ` · ${c.beds} bd` : ''}{c.sqft ? ` · ${c.sqft.toLocaleString('en-CA')} sq ft` : ''}</p>
                    </div>
                    <form action={toggleComp.bind(null, r.id, c.listingId, true)}>
                      <button className="inline-flex h-8 items-center gap-1 rounded-md bg-card px-3 text-sm font-medium shadow-xs ring-1 ring-inset ring-border transition-colors hover:bg-muted"><Plus className="size-4" />Add</button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <aside className="grid content-start gap-4">
          <div className="grid gap-3 rounded-xl bg-card p-5 shadow-card">
            <h2 className="font-semibold">The home</h2>
            <dl className="grid gap-2 text-sm">
              {([
                ['Type', TYPE_LABEL[s.propertyType]], ['Bedrooms', s.beds], ['Bathrooms', s.baths],
                ['Interior', s.sqft ? `${s.sqft.toLocaleString('en-CA')} sq ft` : null], ['Year built', s.yearBuilt], ['Parking', s.parking],
              ] as const).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v ?? '—'}</dd></div>
              ))}
            </dl>
          </div>
          <div className={cn('grid gap-2 rounded-xl bg-card p-5 shadow-card print:hidden')}>
            <h2 className="font-semibold">How this works</h2>
            <p className="text-sm text-muted-foreground">Keyline looks at sold homes of the same type nearby, widening the search only until it has enough. Each sale is adjusted to this home&apos;s size and counted more the closer, newer and more alike it is. The range shows how much those sales disagree.</p>
            <p className="text-[13px] text-muted-foreground">An estimate to start a conversation, not an appraisal.</p>
          </div>
          <a href="/valuations/new" className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-card text-sm font-medium shadow-xs ring-1 ring-inset ring-border transition-colors hover:bg-muted print:hidden">
            <Plus className="size-4" />New valuation</a>
        </aside>
      </section>
    </main>
  );
}
