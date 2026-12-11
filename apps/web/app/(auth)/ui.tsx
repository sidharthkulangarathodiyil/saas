import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes } from 'react';
import { House, MoveUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Sign-in, sign-up, onboarding and 2-step screens. Form on the left; on wide screens, a sample of the report
 * clients actually receive, without changing the sign-in flow.
 */
export function AuthShell({ title, sub, step, children }: { title: string; sub?: string; step?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="flex flex-col px-5 py-8 sm:px-10 lg:px-16">
        <a href="/" className="flex items-center gap-2.5 self-start"><House strokeWidth={1.6} className="size-6 text-[#235d49]" aria-hidden /><span className="text-lg font-semibold tracking-tight">Keyline</span></a>
        <div className="mx-auto grid w-full max-w-[420px] flex-1 content-center gap-7 py-10">
          <div className="grid gap-2">
            {step ? <span className="text-sm font-medium text-violet">{step}</span> : null}
            <h1 className="m-0 font-serif text-[clamp(36px,6vw,55px)] font-normal leading-tight tracking-tight">{title}</h1>
            {sub ? <p className="m-0 text-base text-muted-foreground">{sub}</p> : null}
          </div>
          {children}
        </div>
        <p className="m-0 text-[13px] text-muted-foreground">Home value reports for Canadian real estate professionals.</p>
      </section>
      <Preview />
    </main>
  );
}

function Preview() {
  return (
    <aside aria-hidden className="hidden flex-col justify-center bg-[#eef4ef] px-12 py-16 text-[#192820] lg:flex xl:px-20">
      <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#235d49]">The monthly home report</p>
      <p className="mt-3 max-w-lg font-serif text-[clamp(38px,4.1vw,68px)] leading-[1.04] tracking-tight">A better reason to stay in touch.</p>
      <div className="mt-10 max-w-[470px] border-t-2 border-[#235d49] bg-white p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 border-b border-[#dbe5df] pb-4 text-xs font-semibold"><span>Cedar &amp; Co. Realty</span><span className="text-[#53655c]">Sample · Dec 2026</span></div>
        <p className="mt-5 text-sm text-[#53655c]">24 Cedarfield Lane · Oakville</p>
        <p className="mt-1 text-5xl font-semibold tracking-tight tabular-nums">$1,485,000</p>
        <p className="mt-2 text-sm text-[#53655c]">Estimated range: $1,420,000 to $1,550,000</p>
        <svg viewBox="0 0 400 83" className="mt-5 w-full" fill="none">
          <path d="M0 76H400M0 43H400M0 10H400" stroke="#dbe5df" strokeDasharray="3 4"/>
          <path d="m4 66 65-12 65 6 65-25 65 5 65-17 67-11" stroke="#235d49" strokeWidth="2"/>
          <circle cx="396" cy="12" r="4" fill="#235d49"/>
        </svg>
        <p className="mt-3 flex items-center justify-between text-xs text-[#53655c]">Neighbourhood sales trend <MoveUpRight className="size-4 text-[#235d49]" /></p>
      </div>
    </aside>
  );
}

const control = 'h-14 w-full rounded-[4px] border border-border bg-card px-4 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none';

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
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[4px] bg-[#235d49] px-6 text-[15px] font-medium text-primary-foreground shadow-xs transition-[background-color,transform] hover:bg-[#184334] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60">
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
