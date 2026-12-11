'use client';
/**
 * Watching homes get matched: a progress ring that fills as each client's address is matched to the board record,
 * and a list where each person flips from "searching" to their home, purchase year and price.
 */
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Search, AlertCircle, MapPinOff, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type Row = { id: string; name: string; state: 'matched' | 'searching' | 'help' | 'no_address'; address: string | null; bought: string | null; price: number | null; value: number | null };
type Data = { total: number; matched: number; searching: number; help: number; noAddress: number; rows: Row[] };
const k = (n: number) => `$${Math.round(n / 1000).toLocaleString('en-CA')}K`;

export function MatchingLive() {
  const reduce = useReducedMotion();
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try { const r = await fetch('/api/matching', { cache: 'no-store' }); if (r.ok) { const j = (await r.json()) as Data; setD(j); if (!j.searching) return; } } catch { /* retry */ }
      if (!stop) t = setTimeout(tick, 3000);
    };
    tick(); return () => { stop = true; clearTimeout(t); };
  }, []);
  if (!d) return <div className="h-64 animate-pulse rounded-xl bg-muted" />;
  const pct = d.total ? d.matched / d.total : 0, R = 54, C = 2 * Math.PI * R;
  return (
    <div className="grid gap-6">
      <div className="grid items-center gap-6 rounded-xl bg-card p-6 shadow-card md:grid-cols-[auto_1fr]">
        <div className="relative grid size-36 place-items-center">
          <svg viewBox="0 0 128 128" className="absolute inset-0 -rotate-90"><circle cx="64" cy="64" r={R} fill="none" stroke="var(--muted)" strokeWidth="10" />
            <defs><linearGradient id="kl-ring" x1="0" x2="1"><stop offset="0" stopColor="#ff6b2c" /><stop offset="0.55" stopColor="#d1006f" /><stop offset="1" stopColor="#6d3ff2" /></linearGradient></defs>
            <motion.circle cx="64" cy="64" r={R} fill="none" stroke="url(#kl-ring)" strokeWidth="10" strokeLinecap="round" strokeDasharray={C}
              initial={reduce ? false : { strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - pct) }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} /></svg>
          <div className="text-center"><div className="text-3xl font-semibold tabular-nums">{Math.round(pct * 100)}%</div><div className="text-[12px] text-muted-foreground">matched</div></div>
        </div>
        <div className="grid gap-3">
          <h2 className="text-xl font-semibold">{d.searching ? 'Finding your clients’ homes…' : d.total ? 'Homes matched' : 'No clients yet'}</h2>
          <p className="text-[15px] text-muted-foreground">For each client we match their address to the board record, then pull the home’s details, when they bought and for how much, and today’s value.</p>
          <div className="flex flex-wrap gap-2 text-sm">
            <Pill tone="ok" n={d.matched} label="matched" /><Pill tone="busy" n={d.searching} label="searching" /><Pill tone="warn" n={d.help} label="need a look" /><Pill tone="none" n={d.noAddress} label="no address" />
          </div>
          {!d.searching && d.matched ? <a href="/today" className="inline-flex w-fit items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 font-medium text-white shadow-primary">Go to Today<ArrowRight className="size-4" /></a> : null}
        </div>
      </div>
      <ul className="grid gap-2">
        <AnimatePresence initial={false}>
          {d.rows.map((r, i) => (
            <motion.li key={r.id + r.state} layout initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
              <a href={`/contacts/${r.id}`} className="flex items-center gap-3 rounded-lg bg-card px-4 py-3 shadow-card transition-shadow hover:shadow-lift">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', r.state === 'matched' ? 'bg-ink text-white' : r.state === 'searching' ? 'bg-secondary text-violet' : r.state === 'help' ? 'bg-warning-soft text-warning' : 'bg-muted text-muted-foreground')}>
                  {r.state === 'matched' ? <Check className="size-4" /> : r.state === 'searching' ? <Search className="size-4 animate-pulse" /> : r.state === 'help' ? <AlertCircle className="size-4" /> : <MapPinOff className="size-4" />}
                </span>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.name || 'Client'}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">{r.state === 'matched' ? `${r.address ?? ''}${r.bought ? ` · bought ${r.bought.slice(0, 4)}` : ''}${r.price ? ` for ${k(r.price)}` : ''}` : r.state === 'searching' ? `Looking up ${r.address ?? 'their address'}…` : r.state === 'help' ? 'We couldn’t match this address. Open to fix it.' : 'No address on file. Add one to get a home report.'}</span></span>
                {r.state === 'matched' && r.value ? <span className="shrink-0 text-right"><span className="block font-semibold tabular-nums">{k(r.value)}</span><span className="block text-[12px] text-muted-foreground">today</span></span> : null}
              </a>
            </motion.li>))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function Pill({ tone, n, label }: { tone: 'ok' | 'busy' | 'warn' | 'none'; n: number; label: string }) {
  return <span className={cn('rounded-full px-3 py-1 font-medium', tone === 'ok' ? 'bg-ink text-white' : tone === 'busy' ? 'bg-secondary text-violet' : tone === 'warn' ? 'bg-warning-soft text-warning' : 'bg-muted text-muted-foreground')}><span className="tabular-nums">{n}</span> {label}</span>;
}
