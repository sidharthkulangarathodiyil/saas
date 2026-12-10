'use client';
/**
 * Studio app frame: soft canvas → rounded window → icon rail + content card.
 * Every agent screen sits inside it (app/(app)/layout.tsx), so the look changes in one place.
 * Icons: Lucide only. Motion: the active pill glides between rail items (shared layoutId).
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import { Sun, Users, Inbox, Mail, Radar, CheckCheck, UserRound, Settings, Search } from 'lucide-react';
import { Orb } from './orb';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/today', label: 'Today', icon: Sun },
  { href: '/people', label: 'People', icon: Users },
  { href: '/inbox', label: 'Inbox', icon: Inbox },
  { href: '/mail', label: 'Mail', icon: Mail },
  { href: '/radar', label: 'Market', icon: Radar },
  { href: '/approvals', label: 'Approvals', icon: CheckCheck },
];
const BOTTOM = [
  { href: '/settings', label: 'Settings', icon: Settings },
  { href: '/me', label: 'Me', icon: UserRound },
];

function RailItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: typeof Sun; active: boolean }) {
  const reduce = useReducedMotion();
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} className="group grid justify-items-center gap-1 outline-none">
      <span className="relative grid size-11 place-items-center rounded-full">
        {active && (
          <motion.span layoutId="rail-pill" className="absolute inset-0 rounded-full bg-ink shadow-lift"
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }} />
        )}
        <span className={cn('absolute inset-0 rounded-full bg-card shadow-card transition-opacity', active ? 'opacity-0' : 'opacity-100 group-hover:shadow-lift')} />
        <Icon className={cn('relative size-[19px] transition-colors', active ? 'text-white' : 'text-muted-foreground group-hover:text-foreground')} strokeWidth={1.75} />
      </span>
      <span className={cn('text-[11px] font-medium', active ? 'text-foreground' : 'text-muted-foreground')}>{label}</span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? '';
  const isActive = (href: string) => path === href || path.startsWith(href + '/');
  return (
    <div className="min-h-dvh bg-canvas p-0 md:p-4">
      <div className="mx-auto flex min-h-dvh max-w-[1440px] gap-3 bg-window md:min-h-[calc(100dvh-2rem)] md:rounded-[32px] md:p-3 md:shadow-window md:ring-1 md:ring-white/70">
        {/* Icon rail (desktop) */}
        <nav aria-label="Main" className="sticky top-3 hidden h-[calc(100dvh-3.5rem)] w-[84px] shrink-0 flex-col items-center gap-5 rounded-[26px] bg-rail py-5 md:flex">
          <Link href="/today" aria-label="Keyline home"><Orb size={36} /></Link>
          <Link href="/people?focus=search" aria-label="Search" className="grid size-11 place-items-center rounded-full bg-brand text-white shadow-primary transition-transform hover:scale-105">
            <Search className="size-[18px]" strokeWidth={2} />
          </Link>
          <div className="h-px w-8 bg-border" />
          <div className="grid gap-4">{NAV.map((n) => <RailItem key={n.href} {...n} active={isActive(n.href)} />)}</div>
          <div className="mt-auto grid gap-4">{BOTTOM.map((n) => <RailItem key={n.href} {...n} active={isActive(n.href)} />)}</div>
        </nav>

        {/* Content card */}
        <div className="min-w-0 flex-1 pb-20 md:rounded-[26px] md:bg-card md:pb-0 md:shadow-card md:ring-1 md:ring-border/60">{children}</div>
      </div>

      {/* Bottom bar (mobile) */}
      <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-[24px] bg-card/90 px-2 py-2 shadow-lift ring-1 ring-border/60 backdrop-blur-xl md:hidden">
        {NAV.slice(0, 4).concat(BOTTOM[1]!).map((n) => <RailItem key={n.href} {...n} active={isActive(n.href)} />)}
      </nav>
    </div>
  );
}
