'use client';
/**
 * App frame (Shadcn Space dashboard shell): light sidebar with sections, a top bar with search and the user,
 * content in a centred column. Every agent screen sits inside it (app/(app)/layout.tsx), so the look changes in one place.
 * On phones the sidebar slides in from a menu button. Icons: Lucide only.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
  Sun, Users, Inbox, Mail, Landmark, Calculator, ShieldCheck, CheckCheck, Building2, UserRound, KeyRound, Search, Menu, X, ArrowRightLeft, type LucideIcon,
} from 'lucide-react';
import { Orb } from './orb';
import { cn } from '@/lib/utils';

export interface ShellUser { name: string; email: string; isBroker: boolean; demo: boolean; inbox: number; approvals: number; workspace?: string | undefined }

interface Item { href: string; label: string; icon: LucideIcon; count?: number }

function sections(u: ShellUser): { label: string; items: Item[] }[] {
  return [
    { label: 'Work', items: [
      { href: '/today', label: 'Today', icon: Sun },
      { href: '/inbox', label: 'Replies', icon: Inbox, count: u.inbox },
      { href: '/approvals', label: 'New homeowners', icon: CheckCheck, count: u.approvals },
    ] },
    { label: 'Clients', items: [
      { href: '/people', label: 'People', icon: Users },
      { href: '/valuations', label: 'Valuations', icon: Calculator },
      { href: '/equity', label: 'Equity', icon: Landmark },
      { href: '/consent', label: 'Who you can contact', icon: ShieldCheck },
      { href: '/mail', label: 'Mail', icon: Mail },
    ] },
    ...(u.isBroker ? [{ label: 'Brokerage', items: [{ href: '/broker', label: 'Brokerage console', icon: Building2 }] }] : []),
    { label: 'Account', items: [
      { href: '/me', label: 'Me', icon: UserRound },
      { href: '/me/security', label: 'Security', icon: KeyRound },
      ...(u.workspace ? [{ href: '/workspace/select', label: 'Switch workspace', icon: ArrowRightLeft }] : []),
    ] },
  ];
}

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

function Nav({ user, onNavigate }: { user: ShellUser; onNavigate?: () => void }) {
  const path = usePathname() ?? '';
  // Longest match wins, so /me/security doesn't also light up /me.
  const all = sections(user).flatMap((s) => s.items.map((i) => i.href));
  const active = all.filter((h) => path === h || path.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label="Main" className="grid gap-5">
      {sections(user).map((s) => (
        <div key={s.label} className="grid gap-0.5">
          <span className="px-3 pb-1 text-xs font-medium text-muted-foreground">{s.label}</span>
          {s.items.map(({ href, label, icon: Icon, count }) => (
            <Link key={href} href={href} onClick={onNavigate} aria-current={active === href ? 'page' : undefined}
              className={cn('flex h-9 items-center gap-2.5 rounded-md px-3 text-sm transition-colors',
                active === href ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground')}>
              <Icon className="size-4 shrink-0" strokeWidth={active === href ? 2.25 : 1.75} />
              <span className="flex-1 truncate">{label}</span>
              {count ? <span className="min-w-5 rounded-md bg-primary px-1.5 text-center text-xs font-medium leading-5 text-primary-foreground">{count}</span> : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/today" className="flex items-center gap-2.5 px-3" aria-label="Keyline home">
      <Orb size={26} /><span className="text-[15px] font-semibold tracking-tight">Keyline</span>
    </Link>
  );
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-[256px_minmax(0,1fr)]">
      {/* Sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-border bg-rail px-3 py-4 md:flex">
        <Brand />
        <Nav user={user} />
        {user.demo ? <p className="mx-3 mt-auto rounded-md bg-warning-soft px-3 py-2 text-xs text-warning ring-1 ring-inset ring-warning/20">Demo account. Nothing you send leaves the server.</p> : null}
      </aside>

      {/* Sidebar (phone) */}
      {open ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-foreground/30" onClick={() => setOpen(false)} />
          <aside className="relative flex h-full w-72 flex-col gap-6 overflow-y-auto border-r border-border bg-background px-3 py-4">
            <div className="flex items-center justify-between"><Brand />
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="grid size-9 place-items-center rounded-md hover:bg-muted"><X className="size-4" /></button></div>
            <Nav user={user} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-6">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="grid size-9 place-items-center rounded-md hover:bg-muted md:hidden"><Menu className="size-4" /></button>
          <form action="/people" className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input name="q" placeholder="Search people" aria-label="Search people"
              className="h-9 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30" />
          </form>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {user.workspace ? (
              <Link href="/workspace/select" title={user.workspace} aria-label={`Switch workspace. Current: ${user.workspace}`}
                className="flex h-9 max-w-40 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                <ArrowRightLeft className="size-3.5 shrink-0" />
                <span className="hidden truncate sm:block">{user.workspace}</span>
              </Link>
            ) : null}
            <Link href="/me" className="flex items-center gap-2.5 rounded-md py-1 pl-1 pr-2 hover:bg-muted" aria-label="Your account">
              <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{initials(user.name)}</span>
              <span className="hidden text-left leading-tight sm:grid"><span className="text-sm font-medium">{user.name}</span><span className="text-xs text-muted-foreground">{user.email}</span></span>
            </Link>
          </div>
        </header>
        <div className="pb-10">{children}</div>
      </div>
    </div>
  );
}
