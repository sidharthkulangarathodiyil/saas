'use client';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Search, Check, MapPin, Home, Building2, Rows3, Columns2, Shapes, Loader2, ArrowRight, ArrowLeft, UserRound, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { createValuation, lookupAddress, type Found } from '../actions';

export interface ClientHome {
  contactId: string; name: string; email: string | null; propertyId: string; addressLine: string; unit: string | null; city: string; postalCode: string | null;
  lat: number; lng: number; propertyType: PType | null; beds: number | null; baths: number | null; sqft: number | null; yearBuilt: number | null;
  purchasePrice: number | null; boughtYear: number | null;
}
type PType = 'detached' | 'semi' | 'town' | 'condo_apt' | 'other';
type Picked = { contactId: string | null; name: string | null; propertyId: string | null; addressLine: string; unit: string | null; city: string; postalCode: string | null;
  lat: number; lng: number; facts: Partial<Pick<ClientHome, 'propertyType' | 'beds' | 'baths' | 'sqft' | 'yearBuilt' | 'purchasePrice' | 'boughtYear'>> };

const STEPS = ['Home', 'Details', 'Comparables'] as const;
const TYPES: { v: PType; label: string; icon: typeof Home }[] = [
  { v: 'detached', label: 'Detached', icon: Home }, { v: 'semi', label: 'Semi', icon: Columns2 }, { v: 'town', label: 'Townhouse', icon: Rows3 },
  { v: 'condo_apt', label: 'Condo', icon: Building2 }, { v: 'other', label: 'Other', icon: Shapes },
];
const RUN = ['Locating the home', 'Finding recent sales nearby', 'Ranking the closest matches', 'Working out the value'];
const money = (n: number) => n.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
const initials = (n: string) => n.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';

export function Wizard({ homes, start }: { homes: ClientHome[]; start: ClientHome | null }) {
  const router = useRouter();
  const fromClient = (h: ClientHome): Picked => ({ contactId: h.contactId, name: h.name, propertyId: h.propertyId, addressLine: h.addressLine, unit: h.unit, city: h.city,
    postalCode: h.postalCode, lat: h.lat, lng: h.lng, facts: h });
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<Picked | null>(start ? fromClient(start) : null);
  const [q, setQ] = useState('');
  const [other, setOther] = useState(false);
  const [found, setFound] = useState<Found[]>([]);
  const [lookErr, setLookErr] = useState<string | null>(null);
  const [looking, startLook] = useTransition();
  const [d, setD] = useState({ propertyType: 'detached' as PType, beds: 3 as number | null, baths: 2 as number | null, sqft: '' as string, yearBuilt: '' as string, parking: 1 as number | null });
  const [run, setRun] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  // Prefill the details from what we know about the home.
  useEffect(() => {
    if (!picked) return;
    const f = picked.facts;
    setD((x) => ({ ...x, propertyType: f.propertyType ?? x.propertyType, beds: f.beds ?? x.beds, baths: f.baths != null ? Math.round(f.baths) : x.baths,
      sqft: f.sqft ? String(f.sqft) : '', yearBuilt: f.yearBuilt ? String(f.yearBuilt) : '' }));
  }, [picked]);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? homes.filter((h) => `${h.name} ${h.addressLine} ${h.city}`.toLowerCase().includes(s)) : homes;
    return list.slice(0, 6);
  }, [q, homes]);

  async function go() {
    if (!picked) return;
    setStep(2); setRun(0); setErr(null);
    const ticker = setInterval(() => setRun((r) => Math.min(r + 1, RUN.length - 1)), 750);
    const minWait = new Promise((r) => setTimeout(r, RUN.length * 750));
    const res = await createValuation({
      contactId: picked.contactId, propertyId: picked.propertyId, addressLine: picked.addressLine, unit: picked.unit, city: picked.city, postalCode: picked.postalCode,
      lat: picked.lat, lng: picked.lng,
      subject: { propertyType: d.propertyType, beds: d.beds, baths: d.baths, sqft: d.sqft ? Number(d.sqft) : null, yearBuilt: d.yearBuilt ? Number(d.yearBuilt) : null, parking: d.parking },
    }).catch(() => ({ error: 'Something went wrong. Please try again.' }));
    await minWait; clearInterval(ticker);
    if ('error' in res) { setErr(res.error); return; }
    setRun(RUN.length);
    setTimeout(() => router.push(`/valuations/${res.id}`), 450);
  }

  return (
    <div className="grid gap-5">
      {/* Stepper */}
      <ol className="flex items-center gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2 last:flex-none">
            <span className={cn('flex items-center gap-2 text-sm font-medium', i <= step ? 'text-foreground' : 'text-muted-foreground')} aria-current={i === step ? 'step' : undefined}>
              <span className={cn('grid size-6 place-items-center rounded-full text-xs font-semibold ring-1 ring-inset transition-colors',
                i < step ? 'bg-primary text-primary-foreground ring-primary' : i === step ? 'bg-card text-foreground ring-foreground' : 'bg-card text-muted-foreground ring-border')}>
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>{s}
            </span>
            {i < STEPS.length - 1 ? <span className={cn('h-px flex-1 transition-colors', i < step ? 'bg-primary' : 'bg-border')} /> : null}
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait">
        <motion.section key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}
          className="rounded-xl bg-card p-5 shadow-card md:p-6">
          {step === 0 && (picked ? (
            /* Confirm the home */
            <div className="grid gap-5">
              <div className="grid gap-1">
                <h2 className="text-lg font-semibold">Is this the home?</h2>
                <p className="text-sm text-muted-foreground">Check the address before Keyline looks for sales around it.</p>
              </div>
              <div className="grid gap-4 rounded-lg border border-border p-4 sm:grid-cols-[auto_minmax(0,1fr)]">
                <span className="grid size-12 place-items-center rounded-lg bg-muted"><MapPin className="size-5" strokeWidth={1.75} /></span>
                <div className="grid gap-2">
                  <div>
                    <p className="text-lg font-semibold leading-tight">{picked.unit ? `${picked.unit} - ` : ''}{picked.addressLine}</p>
                    <p className="text-sm text-muted-foreground">{[picked.city, 'ON', picked.postalCode].filter(Boolean).join(', ')}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {picked.name ? <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 font-medium"><UserRound className="size-3" />{picked.name}</span> : null}
                    {picked.facts.propertyType ? <span className="rounded-md bg-muted px-2 py-1">{TYPES.find((t) => t.v === picked.facts.propertyType)?.label}</span> : null}
                    {picked.facts.beds != null ? <span className="rounded-md bg-muted px-2 py-1">{picked.facts.beds} bd</span> : null}
                    {picked.facts.baths != null ? <span className="rounded-md bg-muted px-2 py-1">{picked.facts.baths} ba</span> : null}
                    {picked.facts.sqft ? <span className="rounded-md bg-muted px-2 py-1">{picked.facts.sqft.toLocaleString('en-CA')} sq ft</span> : null}
                    {picked.facts.boughtYear && picked.facts.purchasePrice ? <span className="rounded-md bg-muted px-2 py-1">Bought {picked.facts.boughtYear} · {money(picked.facts.purchasePrice)}</span> : null}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="secondary" onClick={() => setPicked(null)}>Choose another</Button>
                <Button variant="primary" onClick={() => setStep(1)}>That&apos;s the one<ArrowRight /></Button>
              </div>
            </div>
          ) : (
            /* Pick the home */
            <div className="grid gap-4">
              <div className="grid gap-1">
                <h2 className="text-lg font-semibold">Which home?</h2>
                <p className="text-sm text-muted-foreground">Start with a client, or any address in Ontario.</p>
              </div>
              {!other ? (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a client or their address" className="pl-9" aria-label="Search clients" />
                  </div>
                  <div className="grid gap-1">
                    {matches.length ? matches.map((h) => (
                      <button key={h.propertyId + h.contactId} type="button" onClick={() => setPicked(fromClient(h))}
                        className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-muted">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{initials(h.name)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{h.name || 'Client'}</span>
                          <span className="block truncate text-[13px] text-muted-foreground">{h.unit ? `${h.unit} - ` : ''}{h.addressLine}, {h.city}</span>
                        </span>
                        <ArrowRight className="size-4 text-muted-foreground" />
                      </button>
                    )) : <p className="px-2 py-6 text-center text-sm text-muted-foreground">{homes.length ? 'No client matches that.' : 'None of your clients has a home on file yet.'}</p>}
                  </div>
                  <button type="button" onClick={() => setOther(true)} className="justify-self-start text-sm font-medium underline-offset-4 hover:underline">Not a client&apos;s home? Search any address</button>
                </>
              ) : (
                <>
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); startLook(async () => { setLookErr(null); const r = await lookupAddress(q); if ('error' in r) setLookErr(r.error); else setFound(r.results); }); }}>
                    <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="151 Broadview Ave, Toronto" aria-label="Address" />
                    <Button type="submit" variant="primary" disabled={looking}>{looking ? <Loader2 className="animate-spin" /> : <Search />}Find</Button>
                  </form>
                  {lookErr ? <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">{lookErr}</p> : null}
                  <div className="grid gap-1">
                    {found.map((f) => (
                      <button key={`${f.lat},${f.lng}`} type="button" onClick={() => setPicked({ contactId: null, name: null, propertyId: null, ...f, facts: {} })}
                        className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-muted">
                        <MapPin className="size-4 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate text-sm">{f.unit ? `${f.unit} - ` : ''}{f.addressLine}, {f.city} {f.postalCode ?? ''}</span>
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => { setOther(false); setFound([]); setLookErr(null); }} className="justify-self-start text-sm font-medium underline-offset-4 hover:underline">← Back to my clients</button>
                </>
              )}
            </div>
          ))}

          {step === 1 && (
            <div className="grid gap-6">
              <div className="grid gap-1">
                <h2 className="text-lg font-semibold">About the home</h2>
                <p className="text-sm text-muted-foreground">Keyline compares it with homes like it. The closer these are, the tighter the range.</p>
              </div>
              <Field label="Type">
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {TYPES.map((t) => (
                    <button key={t.v} type="button" onClick={() => setD({ ...d, propertyType: t.v })} aria-pressed={d.propertyType === t.v}
                      className={cn('grid justify-items-center gap-1.5 rounded-lg px-2 py-3 text-sm font-medium ring-1 ring-inset transition-colors',
                        d.propertyType === t.v ? 'bg-primary text-primary-foreground ring-primary' : 'bg-card ring-border hover:bg-muted')}>
                      <t.icon className="size-5" strokeWidth={1.75} />{t.label}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="Bedrooms"><Chips value={d.beds} options={[1, 2, 3, 4, 5, 6]} onChange={(v) => setD({ ...d, beds: v })} /></Field>
                <Field label="Bathrooms"><Chips value={d.baths} options={[1, 2, 3, 4, 5]} onChange={(v) => setD({ ...d, baths: v })} /></Field>
                <Field label="Interior size (sq ft)">
                  <Input inputMode="numeric" value={d.sqft} onChange={(e) => setD({ ...d, sqft: e.target.value.replace(/\D/g, '').slice(0, 5) })} placeholder="e.g. 1,650" />
                </Field>
                <Field label="Year built">
                  <Input inputMode="numeric" value={d.yearBuilt} onChange={(e) => setD({ ...d, yearBuilt: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="e.g. 1925" />
                </Field>
                <Field label="Parking spaces"><Chips value={d.parking} options={[0, 1, 2, 3, 4]} onChange={(v) => setD({ ...d, parking: v })} /></Field>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="secondary" onClick={() => setStep(0)}><ArrowLeft />Back</Button>
                <Button variant="primary" onClick={go}><Sparkles />Find comparables</Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-5">
              <div className="grid gap-1">
                <h2 className="text-lg font-semibold">{err ? 'We couldn’t finish' : run >= RUN.length ? 'Done' : 'Working on it…'}</h2>
                <p className="text-sm text-muted-foreground">{picked?.addressLine}, {picked?.city}</p>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-muted">
                <motion.div className="h-full bg-primary" animate={{ width: `${(Math.min(run, RUN.length) / RUN.length) * 100}%` }} transition={{ duration: 0.4 }} />
              </div>
              <ol className="grid gap-3">
                {RUN.map((label, i) => {
                  const state = err && i === run ? 'error' : i < run ? 'done' : i === run ? 'now' : 'next';
                  return (
                    <li key={label} className="flex items-center gap-3">
                      <span className={cn('grid size-7 place-items-center rounded-full ring-1 ring-inset transition-colors',
                        state === 'done' ? 'bg-primary text-primary-foreground ring-primary' : state === 'now' ? 'ring-foreground' : state === 'error' ? 'bg-danger-soft text-destructive ring-destructive/30' : 'ring-border')}>
                        {state === 'done' ? <Check className="size-4" /> : state === 'now' ? <Loader2 className="size-4 animate-spin" /> : <span className="size-1.5 rounded-full bg-border" />}
                      </span>
                      <span className={cn('text-[15px]', state === 'next' ? 'text-muted-foreground' : 'font-medium')}>{label}</span>
                    </li>
                  );
                })}
              </ol>
              {err ? (
                <div className="grid gap-3">
                  <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{err}</p>
                  <Button variant="secondary" className="justify-self-start" onClick={() => setStep(1)}><ArrowLeft />Back to details</Button>
                </div>
              ) : null}
            </div>
          )}
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-2"><span className="text-sm font-medium">{label}</span>{children}</div>;
}

function Chips({ value, options, onChange }: { value: number | null; options: number[]; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o, i) => (
        <button key={o} type="button" onClick={() => onChange(o)} aria-pressed={value === o}
          className={cn('h-9 min-w-10 rounded-md px-3 text-sm font-medium ring-1 ring-inset transition-colors',
            value === o ? 'bg-primary text-primary-foreground ring-primary' : 'bg-card ring-border hover:bg-muted')}>
          {o}{i === options.length - 1 && o > 0 ? '+' : ''}
        </button>
      ))}
    </div>
  );
}
