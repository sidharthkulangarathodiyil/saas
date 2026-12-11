'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { AuthShell, Field, BigButton, ErrorLine, TextLink } from '../ui';

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get('email'));
    setBusy(true); setError(undefined);
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: '/reset-password' });
    setBusy(false);
    // Same answer whether or not the account exists, so this page can't be used to find out who has one.
    if (error && error.status !== 404) setError(error.message ?? 'Could not send the email. Try again.');
    else setSentTo(email);
  }

  if (sentTo) return (
    <AuthShell title="Check your email" sub={`If ${sentTo} has a Keyline account, we sent a link to choose a new password. It expires in an hour.`}>
      <TextLink href="/sign-in">Back to sign in</TextLink>
    </AuthShell>
  );

  return (
    <AuthShell title="Forgot your password?" sub="Enter your email and we'll send you a link to choose a new one.">
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field name="email" type="email" label="Email" autoComplete="email" required autoFocus />
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</BigButton>
        <p className="m-0 text-sm text-muted-foreground">Remembered it? <TextLink href="/sign-in">Sign in</TextLink></p>
      </form>
    </AuthShell>
  );
}
