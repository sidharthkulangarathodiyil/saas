import { cn } from '@/lib/utils';
import { Home, KeyRound, MapPin, Mail, Trophy, LineChart, CalendarDays, Sparkles, type LucideIcon } from 'lucide-react';

/** Every app page uses this shell: same width, padding, title sizes. */
export function Page({ title, subtitle, back, actions, width = 'md', children }: {
  title: string; subtitle?: React.ReactNode; back?: { href: string; label: string }; actions?: React.ReactNode;
  width?: 'sm' | 'md' | 'lg'; children: React.ReactNode;
}) {
  return (
    <main className={cn('kl-rise mx-auto grid gap-6 px-4 py-6 md:px-6 md:py-8', { sm: 'max-w-2xl', md: 'max-w-4xl', lg: 'max-w-6xl' }[width])}>
      <header className="grid gap-1">
        {back ? <a href={back.href} className="mb-1 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">← {back.label}</a> : null}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          {actions}
        </div>
      </header>
      {children}
    </main>
  );
}

/** Calm empty state: orb + one line + one action. */
export type Art = 'home-coin' | 'key' | 'map-pin' | 'envelope' | 'trophy' | 'chart' | 'calendar' | 'sparkle';
const ICON: Record<Art, LucideIcon> = { 'home-coin': Home, key: KeyRound, 'map-pin': MapPin, envelope: Mail, trophy: Trophy, chart: LineChart, calendar: CalendarDays, sparkle: Sparkles };

/** Empty state (Shadcn Space): icon in a soft square, a title, one line and one action. */
export function Empty({ title, line, action, art }: { title: string; line: string; action?: React.ReactNode; art?: Art }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
      {(() => { const I = ICON[art ?? 'sparkle']; return <span className="grid size-11 place-items-center rounded-lg bg-muted"><I className="size-5" strokeWidth={1.75} /></span>; })()}
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">{line}</p>
      {action}
    </div>
  );
}
