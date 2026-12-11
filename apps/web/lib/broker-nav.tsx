'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

const LINKS = [['/broker', 'Overview'], ['/broker/agents', 'Agents'], ['/broker/approvals', 'Approvals'], ['/broker/brand', 'Brand'], ['/broker/log', 'Compliance log']] as const;

/** Pill tabs; the active pill glides between tabs. */
export function BrokerNav() {
  const path = usePathname();
  return (
    <nav aria-label="Brokerage" className="flex w-fit flex-wrap gap-1 rounded-lg bg-muted p-1">
      {LINKS.map(([h, t]) => {
        const on = path === h;
        return (
          <Link key={h} href={h} aria-current={on ? 'page' : undefined} className={cn('relative rounded-md px-3 py-1.5 text-sm font-medium transition-colors', on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
            {on && <motion.span layoutId="broker-tab" className="absolute inset-0 rounded-md bg-card shadow-card" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">{t}</span>
          </Link>
        );
      })}
    </nav>
  );
}
