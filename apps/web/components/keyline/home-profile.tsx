'use client';
/**
 * Client home profile: the "wow" card on a person's page. Address and home details, today's value range rolling in,
 * the climb from purchase price to today, equity, key dates, plain-language insights and nearby sales.
 * Every number comes from the server (board data, valuations, ownership); this component only presents it.
 */
import { motion, useReducedMotion } from 'motion/react';
import { Home, TrendingUp, TrendingDown, CalendarHeart, Cake, KeyRound, Sparkles, MapPin, ArrowUpRight, BellRing } from 'lucide-react';
import { Money } from './motion';
import { Art3D } from './art';
import { cn } from '@/lib/utils';

export interface HomeProfileData {
  firstName: string;
  address: string; city: string; details: string;
  low: number | null; mid: number | null; high: number | null; asOf: string | null; comps: number | null;
  purchasePrice: number | null; closingDate: string | null;
  equityMid: number | null;
  anniversary: { on: string; days: number; years: number } | null;
  birthday: { on: string; days: number } | null;
  insights: { tone: 'up' | 'neutral' | 'act'; text: string }[];
  sold: { address: string; price: number; date: string; distance: number; beds: number | null }[];
  history: { date: string; mid: number }[];
  opens30: number;
}

const k = (n: number) => `$${Math.round(n / 1000).toLocaleString('en-CA')}K`;
const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const EASE = [0.22, 1, 0.36, 1] as const;

export function HomeProfile({ d }: { d: HomeProfileData }) {
  const reduce = useReducedMotion();
  const gain = d.purchasePrice && d.mid ? d.mid - d.purchasePrice : null;
  const pct = gain != null && d.purchasePrice ? Math.round((gain / d.purchasePrice) * 100) : null;
  const rise = (i: number) => (reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.08 * i, duration: 0.5, ease: EASE } });

  return (
    <section className="grid gap-4">
      {/* Hero */}
      <motion.div {...rise(0)} className="panel-ink relative overflow-hidden p-7 md:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-[linear-gradient(90deg,#ff6b2c,#d1006f_55%,#6d3ff2)] opacity-30 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <div className="grid gap-4">
            <div className="flex items-center gap-2 text-sm text-white/70"><Home className="size-4" />{d.firstName}&apos;s home{d.opens30 ? <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[12px] text-white"><BellRing className="size-3" />opened {d.opens30}× this month</span> : null}</div>
            <div><h2 className="text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">{d.address}</h2>
              <p className="text-white/70">{d.city}{d.details ? ` · ${d.details}` : ''}</p></div>
            {d.mid && d.low && d.high ? (
              <div className="grid gap-2">
                <span className="text-sm text-white/60">Worth today</span>
                <span className="text-[44px] font-semibold leading-none tracking-tight tabular-nums md:text-[52px]"><Money value={d.mid} /></span>
                <span className="text-[15px] text-white/70">Likely {k(d.low)} to {k(d.high)}{d.comps ? ` · from ${d.comps} sales nearby` : ''}{d.asOf ? ` · ${day(d.asOf)}` : ''}</span>
                <RangeTrack low={d.low} mid={d.mid} high={d.high} reduce={!!reduce} />
              </div>
            ) : <p className="text-white/70">Finding the value. It appears once the home is matched and comparable sales are in.</p>}
          </div>
          <div className="grid gap-3">
            {gain != null && d.purchasePrice && d.closingDate ? (
              <div className="rounded-xl bg-white/[0.06] p-5 ring-1 ring-inset ring-white/10">
                <div className="flex items-center justify-between text-sm text-white/60"><span>Bought {d.closingDate.slice(0, 4)}</span><span>Today</span></div>
                <div className="mt-1 flex items-center justify-between font-semibold tabular-nums"><span>{k(d.purchasePrice)}</span><span>{d.mid ? k(d.mid) : '—'}</span></div>
                <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#ff6b2c,#d1006f_55%,#6d3ff2)]" initial={reduce ? false : { width: 0 }}
                    animate={{ width: `${Math.min(100, Math.max(8, d.mid ? (d.purchasePrice / d.mid) * 100 : 50))}%` }} transition={{ duration: 1.1, ease: EASE, delay: 0.3 }} />
                </div>
                <div className={cn('mt-3 flex items-center gap-1.5 text-[15px] font-medium', gain >= 0 ? 'text-emerald-300' : 'text-amber-300')}>
                  {gain >= 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}{gain >= 0 ? '+' : '−'}{k(Math.abs(gain))} ({Math.abs(pct ?? 0)}%) since purchase
                </div>
              </div>
            ) : null}
            {d.equityMid ? (
              <div className="flex items-center justify-between rounded-xl bg-white/[0.06] px-5 py-4 ring-1 ring-inset ring-white/10">
                <span className="text-sm text-white/60">Probably owns outright</span><span className="text-xl font-semibold tabular-nums">{k(d.equityMid)}</span>
              </div>) : null}
          </div>
        </div>
      </motion.div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        {/* Insights */}
        <motion.div {...rise(1)} className="grid content-start gap-3 rounded-xl bg-card p-5 ring-1 ring-inset ring-border/60">
          <h3 className="flex items-center gap-2 font-semibold"><Sparkles className="size-4 text-orange" />What stands out</h3>
          {d.insights.length ? d.insights.map((x, i) => (
            <motion.p key={i} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + 0.08 * i }}
              className={cn('flex gap-3 rounded-lg px-3 py-2.5 text-[15px]', x.tone === 'act' ? 'bg-secondary' : 'bg-muted/60')}>
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', x.tone === 'up' ? 'bg-emerald-500' : x.tone === 'act' ? 'bg-primary' : 'bg-muted-foreground/50')} />{x.text}
            </motion.p>)) : <p className="text-[15px] text-muted-foreground">Insights appear once the home is matched and valued.</p>}
          {d.history.length >= 2 ? <Spark points={d.history} reduce={!!reduce} /> : null}
        </motion.div>

        {/* Key dates */}
        <motion.div {...rise(2)} className="grid content-start gap-3 rounded-xl bg-rail/70 p-5 ring-1 ring-inset ring-border/50">
          <h3 className="font-semibold">Key dates</h3>
          <DateRow icon={CalendarHeart} label="Home anniversary" on={d.anniversary?.on} days={d.anniversary?.days} extra={d.anniversary ? `${d.anniversary.years} ${d.anniversary.years === 1 ? 'year' : 'years'}` : null} empty="Appears once we know when they bought" />
          <DateRow icon={Cake} label="Birthday" on={d.birthday?.on} days={d.birthday?.days} empty="Add it below" />
          <DateRow icon={KeyRound} label="Bought" on={d.closingDate ?? undefined} days={undefined} extra={d.purchasePrice ? k(d.purchasePrice) : null} empty="Not known yet" plain />
        </motion.div>
      </div>

      {/* Nearby sales */}
      {d.sold.length ? (
        <motion.div {...rise(3)} className="grid gap-3">
          <h3 className="flex items-center gap-2 font-semibold"><MapPin className="size-4 text-violet" />Sold nearby <span className="text-sm font-normal text-muted-foreground">· last 12 months, from board data</span></h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {d.sold.map((s, i) => (
              <motion.div key={i} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + 0.06 * i }}
                className="group grid gap-1 rounded-xl bg-card p-4 ring-1 ring-inset ring-border/60 transition-shadow hover:shadow-lift">
                <span className="text-[22px] font-semibold tabular-nums">{k(s.price)}</span>
                <span className="truncate text-[15px]">{s.address}</span>
                <span className="text-[13px] text-muted-foreground">Sold {day(s.date)} · {s.distance < 1000 ? `${Math.round(s.distance / 10) * 10} m` : `${(s.distance / 1000).toFixed(1)} km`} away{s.beds ? ` · ${s.beds} bd` : ''}</span>
                {d.mid ? <span className={cn('text-[13px] font-medium', s.price >= d.mid ? 'text-emerald-600' : 'text-muted-foreground')}>{s.price >= d.mid ? 'Above' : 'Below'} {d.firstName}&apos;s estimate</span> : null}
              </motion.div>))}
          </div>
        </motion.div>
      ) : (
        <motion.div {...rise(3)} className="flex items-center gap-4 rounded-xl bg-muted/50 p-5 ring-1 ring-inset ring-border/60">
          <Art3D name="map-pin" size={64} /><p className="text-[15px] text-muted-foreground">Nearby sales show here once TREB data is connected for your account. <a href="/me/data" className="inline-flex items-center gap-0.5 font-medium text-violet">Connect<ArrowUpRight className="size-3.5" /></a></p>
        </motion.div>
      )}
    </section>
  );
}

function RangeTrack({ low, mid, high, reduce }: { low: number; mid: number; high: number; reduce: boolean }) {
  const pos = high > low ? ((mid - low) / (high - low)) * 100 : 50;
  return (
    <div className="relative mt-1 h-2 max-w-md rounded-full bg-white/10">
      <motion.div className="absolute inset-y-0 rounded-full bg-gradient-to-r from-white/20 via-white/50 to-white/20" initial={reduce ? false : { left: '50%', right: '50%' }} animate={{ left: '0%', right: '0%' }} transition={{ duration: 0.9, ease: EASE }} />
      <motion.span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-lg ring-4 ring-white/20"
        initial={reduce ? false : { left: '50%', scale: 0 }} animate={{ left: `${pos}%`, scale: 1 }} transition={{ delay: 0.5, type: 'spring', stiffness: 300, damping: 20 }} />
    </div>
  );
}

function Spark({ points, reduce }: { points: { date: string; mid: number }[]; reduce: boolean }) {
  const W = 320, H = 64, lo = Math.min(...points.map((p) => p.mid)), hi = Math.max(...points.map((p) => p.mid));
  const x = (i: number) => (i / (points.length - 1)) * W, y = (v: number) => (hi === lo ? H / 2 : H - 6 - ((v - lo) / (hi - lo)) * (H - 12));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.mid).toFixed(1)}`).join(' ');
  return (
    <div className="mt-1 grid gap-1">
      <span className="text-[13px] text-muted-foreground">Estimate over time</span>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full" role="img" aria-label="Estimate over time">
        <defs><linearGradient id="kl-spark" x1="0" x2="1"><stop offset="0" stopColor="#ff6b2c" /><stop offset="0.55" stopColor="#d1006f" /><stop offset="1" stopColor="#6d3ff2" /></linearGradient></defs>
        <motion.path d={d} fill="none" stroke="url(#kl-spark)" strokeWidth="2.5" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: EASE, delay: 0.4 }} />
      </svg>
      <div className="flex justify-between text-[12px] text-muted-foreground"><span>{k(points[0]!.mid)}</span><span>{k(points.at(-1)!.mid)}</span></div>
    </div>
  );
}

function DateRow({ icon: Icon, label, on, days, extra, empty, plain }: { icon: typeof Cake; label: string; on?: string; days?: number; extra?: string | null; empty: string; plain?: boolean }) {
  const soon = days != null && days <= 30;
  return (
    <div className="flex items-center gap-3 rounded-lg bg-card p-3 shadow-card">
      <span className={cn('grid size-10 place-items-center rounded-md', soon ? 'bg-[linear-gradient(90deg,#ff6b2c,#d1006f_55%,#6d3ff2)] text-white' : 'bg-secondary text-violet')}><Icon className="size-[18px]" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[13px] text-muted-foreground">{label}</span>
        <span className="block font-medium">{on ? (plain ? new Date(on + 'T12:00:00Z').toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : day(on)) : <span className="font-normal text-muted-foreground">{empty}</span>}{extra ? <span className="font-normal text-muted-foreground"> · {extra}</span> : null}</span></span>
      {days != null ? <span className={cn('rounded-full px-2.5 py-1 text-[12px] font-medium', soon ? 'bg-secondary text-primary' : 'bg-muted text-muted-foreground')}>{days === 0 ? 'Today' : `in ${days} d`}</span> : null}
    </div>
  );
}

