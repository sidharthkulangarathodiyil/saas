'use client';
/**
 * Animated 4-step flow for a PropTx agreement: Agent signs → Keyline confirms → Broker approves → PropTx key.
 * The bar fills to the current step; the current step pulses; a stalled step (declined/expired/paused) turns red.
 */
import { motion, useReducedMotion } from 'motion/react';
import { Check, PenLine, Building2, UserCheck, KeyRound, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

const STEPS = [
  { label: 'Agent signs', who: 'in PropTx', icon: PenLine },
  { label: 'Keyline confirms', who: 'vendor terms', icon: Building2 },
  { label: 'Broker approves', who: 'broker of record', icon: UserCheck },
  { label: 'Key arrives', who: 'PropTx, data on', icon: KeyRound },
];

export function AgreementFlow({ done, stalled, compact }: { done: number; stalled?: boolean; compact?: boolean }) {
  const reduce = useReducedMotion();
  const pct = Math.min(1, done / (STEPS.length));
  return (
    <div className={cn('relative grid grid-cols-4', compact ? 'gap-1' : 'gap-2')}>
      <div className="absolute left-[12.5%] right-[12.5%] top-5 h-1 rounded-full bg-muted" />
      <motion.div className={cn('absolute left-[12.5%] top-5 h-1 rounded-full', stalled ? 'bg-destructive' : 'bg-brand')}
        initial={reduce ? false : { width: 0 }} animate={{ width: `${(Math.min(done, STEPS.length - 1) / (STEPS.length - 1)) * 75}%` }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
      {STEPS.map((s, i) => {
        const isDone = i < done, isNow = i === done && !stalled && done < STEPS.length, isStuck = stalled && i === done;
        const Icon = isDone ? Check : isStuck ? AlertTriangle : s.icon;
        return (
          <div key={s.label} className="relative grid justify-items-center gap-1.5 text-center">
            <motion.span
              initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.12 * i, type: 'spring', stiffness: 380, damping: 22 }}
              className={cn('relative grid size-10 place-items-center rounded-full ring-4 ring-card',
                isDone ? 'bg-ink text-white' : isStuck ? 'bg-destructive text-white' : isNow ? 'bg-brand text-white shadow-primary' : 'bg-muted text-muted-foreground')}>
              {isNow && !reduce ? <span className="absolute inset-0 animate-ping rounded-full bg-primary/30" /> : null}
              <Icon className="relative size-[18px]" strokeWidth={2} />
            </motion.span>
            {!compact ? <><span className={cn('text-[13px] font-medium', isDone || isNow ? 'text-foreground' : 'text-muted-foreground')}>{s.label}</span>
              <span className="text-[12px] text-muted-foreground">{s.who}</span></> : null}
          </div>
        );
      })}
      <span className="sr-only">{Math.round(pct * 100)}% done</span>
    </div>
  );
}
