'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { AuthShell, Field, BigButton, ErrorLine } from '../../ui';

export default function TwoFactorPage() {
  const [useBackup, setUseBackup] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const code = String(f.get('code')).replace(/\s/g, '');
    setBusy(true); setError(undefined);
    const { error } = useBackup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code, trustDevice: f.get('trust') === 'on' });
    if (error) { setBusy(false); setError(error.message ?? "That code didn't work. Try again."); return; }
    window.location.href = safeNext();
  }

  return (
    <AuthShell title="One more step" sub={useBackup ? 'Enter one of your backup codes.' : 'Enter the 6-digit code from your authenticator app.'}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field key={useBackup ? 'backup' : 'totp'} name="code" label={useBackup ? 'Backup code' : 'Code'} autoComplete="one-time-code"
          inputMode={useBackup ? 'text' : 'numeric'} required autoFocus />
        {useBackup ? null : (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" name="trust" className="size-4 accent-violet" /> Trust this device for 30 days
          </label>
        )}
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy}>{busy ? 'Checking…' : 'Verify'}</BigButton>
        <button type="button" onClick={() => { setUseBackup(!useBackup); setError(undefined); }}
          className="text-[15px] font-medium text-violet hover:underline">
          {useBackup ? 'Use my authenticator app' : 'Use a backup code instead'}
        </button>
      </form>
    </AuthShell>
  );
}

/** Only same-site paths, never a full URL (prevents open redirects). */
function safeNext(): string {
  const n = new URLSearchParams(window.location.search).get('next');
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/today';
}
