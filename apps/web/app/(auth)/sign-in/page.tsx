'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { AuthShell, Field, BigButton, ErrorLine } from '../ui';

export default function SignInPage() {
  const [mode, setMode] = useState<'password' | 'link'>('password');
  const [error, setError] = useState<string>();
  const [linkSent, setLinkSent] = useState(false);
  const [busy, setBusy] = useState(false);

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
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 16 }}>
        <Field name="email" type="email" label="Email" autoComplete="email" required />
        {mode === 'password' ? <Field name="password" type="password" label="Password" autoComplete="current-password" required /> : null}
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy}>{busy ? 'One moment…' : mode === 'password' ? 'Sign in' : 'Email me a link'}</BigButton>
        <button type="button" onClick={() => setMode(mode === 'password' ? 'link' : 'password')}
          style={{ background: 'none', border: 0, color: '#6d3ff2', font: '500 15px Poppins, sans-serif', cursor: 'pointer' }}>
          {mode === 'password' ? 'Email me a sign-in link instead' : 'Use my password'}
        </button>
        <p style={{ margin: 0, fontSize: 14, color: '#5c5870' }}>New to Keyline? <a href="/sign-up" style={{ color: '#6d3ff2', fontWeight: 500 }}>Start free</a></p>
      </form>
    </AuthShell>
  );
}

/** Only same-site paths, never a full URL (prevents open redirects). */
function safeNext(): string {
  const n = new URLSearchParams(window.location.search).get('next');
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/today';
}
