'use client';
/**
 * Keyline motion kit. One timing system so everything moves the same way:
 * enter 220ms ease-out, stagger 60ms, exit 160ms. Respects "reduce motion" (falls back to no movement).
 */
import * as React from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import NumberFlow from '@number-flow/react';

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Fades + rises into place when it scrolls into view. */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.22, ease: EASE, delay }}>
      {children}
    </motion.div>
  );
}

/** Children enter one after another (Today cards, lists). Removed items slide out. */
export function Stagger({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const items = React.Children.toArray(children);
  return (
    <div className={className}>
      <AnimatePresence initial={!reduce} mode="popLayout">
        {items.map((child, i) => (
          <motion.div key={(child as React.ReactElement).key ?? i} layout={!reduce}
            initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, x: 40, transition: { duration: 0.16 } }}
            transition={{ duration: 0.22, ease: EASE, delay: reduce ? 0 : i * 0.06 }}>
            {child}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** A plain count that rolls up when it first appears (stat tiles). */
export function Count({ value, className }: { value: number; className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  return <span ref={ref} className={className}><NumberFlow value={inView ? value : 0} locales="en-CA" willChange /></span>;
}

/** Money that rolls digit by digit when it changes or first appears. */
export function Money({ value, className }: { value: number; className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  return (
    <span ref={ref} className={className}>
      <NumberFlow value={inView ? Math.round(value) : 0} format={{ style: 'currency', currency: 'CAD', maximumFractionDigits: 0, currencyDisplay: 'narrowSymbol' }} locales="en-CA" willChange />
    </span>
  );
}

/** A value range that counts up together: $1,400,000 – $1,560,000. */
export function MoneyRange({ low, high, className }: { low: number; high: number; className?: string }) {
  return <span className={className}><Money value={low} /> – <Money value={high} /></span>;
}

/** Draws a range bar where the likely value sits between low and high. */
export function RangeBar({ low, mid, high }: { low: number; mid: number; high: number }) {
  const reduce = useReducedMotion();
  const pct = high > low ? ((mid - low) / (high - low)) * 100 : 50;
  return (
    <div className="relative mt-3 h-2 rounded-full bg-accent" aria-hidden>
      <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-orange via-primary to-violet"
        initial={reduce ? false : { width: 0 }} whileInView={{ width: '100%' }} viewport={{ once: true }} transition={{ duration: 0.7, ease: EASE }} />
      <motion.span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-foreground shadow"
        style={{ left: `${pct}%` }} initial={reduce ? false : { scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.55, type: 'spring', stiffness: 400, damping: 18 }} />
    </div>
  );
}

/** Small success burst on the orb after an action ("Saved", "Sent"). */
export function useCelebrate() {
  const [n, setN] = React.useState(0);
  return { key: n, celebrate: () => setN((x) => x + 1) };
}
