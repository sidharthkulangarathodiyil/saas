'use client';
/**
 * First-run journey on Today: six steps from an empty account to monthly reports going out, each with one button.
 * Shows until every step is done (or the agent hides it). The current step glows; finished steps get a tick.
 */
import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Upload, Home, KeyRound, Palette, Send, Sparkles, X, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StartStep { key: string; done: boolean; title: string; line: string; href: string; cta: string }
const ICONS: Record<string, typeof Upload> = { import: Upload, match: Home, data: KeyRound, brand: Palette, reports: Send, first: Sparkles };

export function GetStarted({ steps }: { steps: StartStep[] }) {
  const reduce = useReducedMotion();
  const [hidden, setHidden] = useState(false);
  const done = steps.filter((s) => s.done).length;
  if (hidden || done === steps.length) return null;
  const current = steps.findIndex((s) => !s.done);
  const pct = Math.round((done / steps.length) * 100);
  return (
    <motion.section initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-xl bg-card p-6 shadow-card ring-1 ring-inset ring-border/60">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-28 size-72 rounded-full bg-brand opacity-[0.12] blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Get Keyline working for you</h2>
          <p className="text-[15px] text-muted-foreground">{done} of {steps.length} done. About 15 minutes in total; your clients start getting monthly home reports at the end.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium tabular-nums">{pct}%</span>
          <button onClick={() => setHidden(true)} aria-label="Hide for now" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted"><X className="size-4" /></button>
        </div>
      </div>
      <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
        <motion.div className="h-full rounded-full bg-brand" initial={reduce ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      <ol className="relative mt-5 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {steps.map((s, i) => {
          const Icon = s.done ? Check : ICONS[s.key] ?? Sparkles, now = i === current;
          return (
            <motion.li key={s.key} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
              <a href={s.href} className={cn('group flex h-full items-start gap-3 rounded-lg p-4 ring-1 ring-inset transition-shadow',
                now ? 'bg-secondary ring-primary/30 shadow-lift' : s.done ? 'bg-muted/40 ring-border/50' : 'bg-card ring-border/60 hover:shadow-card')}>
                <span className={cn('relative grid size-9 shrink-0 place-items-center rounded-full', s.done ? 'bg-ink text-white' : now ? 'bg-brand text-white' : 'bg-muted text-muted-foreground')}>
                  {now && !reduce ? <span className="absolute inset-0 animate-ping rounded-full bg-primary/25" /> : null}<Icon className="relative size-4" />
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className={cn('font-medium', s.done && 'text-muted-foreground line-through decoration-1')}>{i + 1}. {s.title}</span>
                  <span className="text-[13px] text-muted-foreground">{s.line}</span>
                  {now ? <span className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-primary">{s.cta}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span> : null}
                </span>
              </a>
            </motion.li>
          );
        })}
      </ol>
    </motion.section>
  );
}
