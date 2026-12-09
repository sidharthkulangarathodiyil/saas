'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { AuthShell, Field, BigButton, ErrorLine } from '../ui';

export default function SignUpPage() {
  const [error, setError] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email'));
    setBusy(true); setError(undefined);
    const { error } = await authClient.signUp.email({
      name: String(f.get('name')), email, password: String(f.get('password')), callbackURL: safeNext(),
    });
    setBusy(false);
    if (error) setError(error.message ?? 'Could not create your account');
    else setSentTo(email);
  }

  if (sentTo) return (
    <AuthShell title="Check your email" sub={`We sent a link to ${sentTo}. Tap it to confirm and continue.`}>
      <a href="/sign-in" style={{ color: '#6d3ff2', fontWeight: 500 }}>Back to sign in</a>
    </AuthShell>
  );

  return (
    <AuthShell title="Start free" sub="For REALTORS® in Canada. No card needed.">
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 16 }}>
        <Field name="name" label="Your name" autoComplete="name" required />
        <Field name="email" type="email" label="Work email" autoComplete="email" required />
        <Field name="password" type="password" label="Password (10+ characters)" autoComplete="new-password" minLength={10} required />
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy}>{busy ? 'Creating…' : 'Create account'}</BigButton>
        <p style={{ margin: 0, fontSize: 14, color: '#5c5870' }}>Have an account? <a href="/sign-in" style={{ color: '#6d3ff2', fontWeight: 500 }}>Sign in</a></p>
      </form>
    </AuthShell>
  );
}

function safeNext(): string {
  const n = new URLSearchParams(window.location.search).get('next');
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/onboarding';
}
