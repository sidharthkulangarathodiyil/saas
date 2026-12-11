'use client';
import { useActionState, useState } from 'react';
import { Copy, Check, LogIn } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { setDemo, type DemoState } from './actions';

export function DemoSwitch({ on, disabled }: { on: boolean; disabled: boolean }) {
  const [state, action, pending] = useActionState<DemoState, FormData>(setDemo, {});
  return (
    <form action={action} onSubmit={(e) => { if (on && !confirm('Delete the demo brokerage and all its sample data?')) e.preventDefault(); }}
      className="flex flex-wrap items-center gap-4">
      <input type="hidden" name="on" value={String(!on)} />
      <button type="submit" role="switch" aria-checked={on} aria-label="Demo data" disabled={disabled || pending}
        className={cn('relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-50', on ? 'bg-primary' : 'bg-muted ring-1 ring-inset ring-border')}>
        <span className={cn('absolute top-1 size-6 rounded-full bg-white shadow-card transition-transform', on ? 'translate-x-7' : 'translate-x-1')} />
      </button>
      <div className="grid">
        <span className="text-lg font-semibold">Demo data is {pending ? (on ? 'switching off…' : 'switching on…') : on ? 'on' : 'off'}</span>
        {pending ? <span className="text-sm text-muted-foreground">{on ? 'Removing everything…' : 'Creating the brokerage, 36 clients and their history. About 10 seconds.'}</span> : null}
      </div>
      {state.error ? <p role="alert" className="w-full text-destructive">{state.error}</p> : null}
    </form>
  );
}

export function DemoLogin({ email, password }: { email: string; password: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function signInAsDemo() {
    if (!confirm('This signs you out of the staff panel and into the demo account. Continue?')) return;
    setBusy(true); setError(undefined);
    await authClient.signOut();
    const { error } = await authClient.signIn.email({ email, password, callbackURL: '/today' });
    if (error) { setBusy(false); setError(error.message ?? 'Could not sign in.'); return; }
    window.location.href = '/today';
  }
  return (
    <Card className="grid gap-4 p-6">
      <div><h2 className="text-lg font-semibold">Demo login</h2>
        <p className="text-[15px] text-muted-foreground">Maya Chen, broker of record. Share it with anyone who should try the product; it stops working when you switch the demo off.</p></div>
      <div className="grid gap-2 sm:grid-cols-2">
        <CopyField label="Email" value={email} />
        <CopyField label="Password" value={password} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={signInAsDemo} disabled={busy}><LogIn />{busy ? 'Signing in…' : 'Sign in as the demo user'}</Button>
        <span className="text-sm text-muted-foreground">Or open /sign-in in a private window and use these details.</span>
      </div>
      {error ? <p role="alert" className="text-destructive">{error}</p> : null}
    </Card>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-1">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2 rounded-md bg-secondary px-3 py-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-[15px]">{value}</code>
        <button type="button" aria-label={`Copy ${label.toLowerCase()}`} className="text-violet"
          onClick={() => { navigator.clipboard?.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </button>
      </div>
    </div>
  );
}
