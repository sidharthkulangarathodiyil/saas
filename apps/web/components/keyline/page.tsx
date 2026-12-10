import { cn } from '@/lib/utils';
import { Orb } from './orb';
import { Art3D } from './art';

/** Every app page uses this shell: same width, padding, title sizes. */
export function Page({ title, subtitle, back, actions, width = 'md', children }: {
  title: string; subtitle?: React.ReactNode; back?: { href: string; label: string }; actions?: React.ReactNode;
  width?: 'sm' | 'md' | 'lg'; children: React.ReactNode;
}) {
  return (
    <main className={cn('kl-rise mx-auto grid gap-6 px-5 py-10 md:px-8 md:py-12', { sm: 'max-w-xl', md: 'max-w-3xl', lg: 'max-w-5xl' }[width])}>
      {back ? <a href={back.href} className="text-[15px] font-medium text-violet hover:underline">← {back.label}</a> : null}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-10 tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-[17px] leading-relaxed text-muted-foreground">{subtitle}</p> : null}
        </div>
        {actions}
      </header>
      {children}
    </main>
  );
}

/** Calm empty state: orb + one line + one action. */
export type Art = 'home-coin' | 'key' | 'map-pin' | 'envelope' | 'trophy' | 'chart' | 'calendar' | 'sparkle';
/** Empty state: a 3D object from public/3d (when given) or the orb, then one line + one action. */
export function Empty({ title, line, action, art }: { title: string; line: string; action?: React.ReactNode; art?: Art }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-xl bg-card px-6 py-14 text-center shadow-card">
      {art ? <Art3D name={art} /> : <Orb size={64} breathe />}
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-sm text-muted-foreground">{line}</p>
      {action}
    </div>
  );
}
