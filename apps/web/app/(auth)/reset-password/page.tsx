'use client';
import { useEffect, useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { AuthShell, Field, BigButton, ErrorLine, TextLink } from '../ui';

export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setToken(q.get('token'));
    setLinkError(!!q.get('error') || !q.get('token'));
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password')), again = String(f.get('again'));
    if (password !== again) { setError("The two passwords don't match."); return; }
    if (!token) return;
    setBusy(true); setError(undefined);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setBusy(false);
    if (error) setError(error.message ?? 'Could not change your password. The link may have expired.');
    else setDone(true);
  }

  if (done) return (
    <AuthShell title="Password changed" sub="You can sign in with your new password now.">
      <TextLink href="/sign-in">Sign in</TextLink>
    </AuthShell>
  );
  if (linkError) return (
    <AuthShell title="This link has expired" sub="Reset links work once and expire after an hour. Ask for a new one.">
      <TextLink href="/forgot-password">Send a new link</TextLink>
    </AuthShell>
  );

  return (
    <AuthShell title="Choose a new password" sub="At least 10 characters.">
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field name="password" type="password" label="New password" autoComplete="new-password" minLength={10} required autoFocus />
        <Field name="again" type="password" label="New password again" autoComplete="new-password" minLength={10} required />
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy || !token}>{busy ? 'Saving…' : 'Save new password'}</BigButton>
      </form>
    </AuthShell>
  );
}
