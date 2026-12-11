'use client';
import { useEffect, useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { AuthShell, Field, BigButton, ErrorLine } from '../ui';

export default function SignInPage() {
  const [mode, setMode] = useState<'password' | 'link'>('password');
  const [error, setError] = useState<string>();
  const [linkSent, setLinkSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email'));
    setBusy(true); setError(undefined);
    const { error } = mode === 'password'
      ? await authClient.signIn.email({ email, password: String(f.get('password')), callbackURL: safeNext() })
      : await authClient.signIn.magicLink({ email, callbackURL: safeNext() });
    setBusy(false);
    if (error) setError(error.message ?? 'Could not sign in');
    else if (mode === 'link') setLinkSent(true);
  }

  if (linkSent) return <AuthShell title="Check your email" sub="We sent you a sign-in link. It works once and expires in 15 minutes." >{null}</AuthShell>;

  return (
    <AuthShell title="Welcome back">
      <form method="post" onSubmit={onSubmit} className="grid gap-4">
        <Field name="email" type="email" label="Email" autoComplete="email" required />
        {mode === 'password' ? <Field name="password" type="password" label="Password" autoComplete="current-password" required
          hint={<a href="/forgot-password" className="font-medium text-violet hover:underline">Forgot your password?</a>} /> : null}
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy || !ready}>{busy ? 'One moment…' : mode === 'password' ? 'Sign in' : 'Email me a link'}</BigButton>
        <button type="button" onClick={() => setMode(mode === 'password' ? 'link' : 'password')}
          className="text-[15px] font-medium text-violet hover:underline">
          {mode === 'password' ? 'Email me a sign-in link instead' : 'Use my password'}
        </button>
        <p className="m-0 text-sm text-muted-foreground">New to Keyline? <a href="/sign-up" className="font-medium text-violet hover:underline">Start free</a></p>
      </form>
    </AuthShell>
  );
}

/** Only same-site paths, never a full URL (prevents open redirects). */
function safeNext(): string {
  const n = new URLSearchParams(window.location.search).get('next');
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/today';
}
