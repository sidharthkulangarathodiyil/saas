import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes } from 'react';
import { Phone, Home, MailCheck, ShieldCheck } from 'lucide-react';
import { Orb } from '@/components/keyline/orb';
import { cn } from '@/lib/utils';

/**
 * Sign-in, sign-up, onboarding and 2-step screens. Form on the left; on wide screens, a concrete preview of what
 * the agent gets (one real-looking Today card), instead of marketing copy. Design tokens only.
 */
export function AuthShell({ title, sub, step, children }: { title: string; sub?: string; step?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="flex flex-col px-5 py-8 sm:px-10 lg:px-16">
        <a href="/" className="flex items-center gap-2.5 self-start"><Orb size={30} /><span className="text-lg font-semibold tracking-tight">Keyline</span></a>
        <div className="mx-auto grid w-full max-w-[420px] flex-1 content-center gap-7 py-10">
          <div className="grid gap-2">
            {step ? <span className="text-sm font-medium text-violet">{step}</span> : null}
            <h1 className="m-0 text-[30px] font-semibold leading-[38px] tracking-tight">{title}</h1>
            {sub ? <p className="m-0 text-base text-muted-foreground">{sub}</p> : null}
          </div>
          {children}
        </div>
        <p className="m-0 text-[13px] text-muted-foreground">For REALTORS® in Canada. Your clients&apos; data stays in Canada.</p>
      </section>
      <Preview />
    </main>
  );
}

function Preview() {
  return (
    <aside aria-hidden className="panel-ink relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-center lg:gap-6 lg:p-14 xl:p-20">
      <div className="relative grid max-w-md gap-2">
        <p className="m-0 text-sm text-white/60">Tuesday morning</p>
        <p className="m-0 text-[26px] font-semibold leading-snug tracking-tight">Keyline watches every home in your book and tells you who to call today, and why.</p>
      </div>
      <div className="relative grid max-w-md gap-3">
        <div className="grid gap-3 rounded-2xl bg-white/[0.07] p-5 ring-1 ring-inset ring-white/10">
          <span className="text-[13px] font-medium uppercase tracking-wider text-orange">Your next move</span>
          <span className="text-xl font-semibold">Omar Haddad</span>
          <span className="text-[15px] text-white/75">Omar&apos;s mortgage renews in about 3 months. His home is likely worth $1.62M to $1.79M.</span>
          <span className="inline-flex h-10 items-center gap-2 self-start rounded-md bg-white px-4 text-sm font-medium text-foreground"><Phone className="size-4" />Call Omar</span>
        </div>
        {[
          [Home, 'Marcus Lee’s home was just listed with another brokerage', '2 days ago'],
          [MailCheck, 'Priya Sharma replied to her home report', '4 hours ago'],
          [ShieldCheck, 'You can email 31 of 36 people today', 'CASL checked'],
        ].map(([Icon, t, s], i) => {
          const I = Icon as typeof Home;
          return (
            <div key={i} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-4 py-3 ring-1 ring-inset ring-white/10">
              <I className="size-5 shrink-0 text-white/70" />
              <span className="min-w-0 flex-1 truncate text-[15px] text-white/85">{t as string}</span>
              <span className="shrink-0 text-[13px] text-white/50">{s as string}</span>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

const control = 'h-14 w-full rounded-md border-[1.5px] border-border bg-card px-4 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none';

export function Field({ label, hint, className, ...rest }: { label: string; hint?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <input {...rest} className={cn(control, className)} />
      {hint ? <span className="text-[13px] font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function SelectField({ label, hint, children, ...rest }: { label: string; hint?: ReactNode; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <select {...rest} className={cn(control, 'appearance-none bg-[length:16px] bg-[right_16px_center] bg-no-repeat pr-10')}
        style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235c5870' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}>
        {children}
      </select>
      {hint ? <span className="text-[13px] font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function BigButton({ children, disabled, onClick, type = 'submit' }: { children: ReactNode; disabled?: boolean; onClick?: () => void; type?: 'submit' | 'button' }) {
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-6 text-[15px] font-medium text-primary-foreground shadow-xs transition-[background-color,transform] hover:bg-primary-hover active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60">
      {children}
    </button>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  return <p role="alert" className="m-0 text-sm text-destructive">{children}</p>;
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="font-medium text-violet hover:underline">{children}</a>;
}
