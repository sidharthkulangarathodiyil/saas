'use client';
/**
 * Turn on 2-step verification (authenticator app).
 * 1. Confirm the password → Better Auth makes a secret + backup codes (not active yet).
 * 2. Scan the QR code, type the 6-digit code → verifyTotp switches 2-step on and refreshes the session.
 * 3. Save the backup codes, then continue.
 */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { authClient } from '@/lib/auth-client';
import { Field, BigButton, ErrorLine } from '@/app/(auth)/ui';

type Step = { kind: 'password' } | { kind: 'scan'; uri: string; backupCodes: string[] } | { kind: 'done'; backupCodes: string[] };

export function TwoFactorSetup({ doneHref, doneLabel = 'Continue' }: { doneHref: string; doneLabel?: string }) {
  const [step, setStep] = useState<Step>({ kind: 'password' });
  const [qr, setQr] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (step.kind === 'scan') QRCode.toDataURL(step.uri, { width: 220, margin: 1 }).then(setQr).catch(() => setQr(undefined));
  }, [step]);

  async function confirmPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password'));
    setBusy(true); setError(undefined);
    const { data, error } = await authClient.twoFactor.enable({ password });
    setBusy(false);
    if (error || !data || data.method !== 'totp') { setError(error?.message ?? 'Could not start setup. Check your password.'); return; }
    setStep({ kind: 'scan', uri: data.totpURI, backupCodes: data.backupCodes });
  }

  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step.kind !== 'scan') return;
    const code = String(new FormData(e.currentTarget).get('code')).replace(/\s/g, '');
    setBusy(true); setError(undefined);
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    setBusy(false);
    if (error) { setError(error.message ?? "That code didn't work. Check the time on your phone and try again."); return; }
    setStep({ kind: 'done', backupCodes: step.backupCodes });
  }

  if (step.kind === 'password') {
    return (
      <form onSubmit={confirmPassword} className="grid gap-4">
        <p className="m-0 text-[15px] text-muted-foreground">You&apos;ll need an authenticator app, such as Google Authenticator, 1Password or Authy. First, confirm it&apos;s you.</p>
        <Field name="password" type="password" label="Your password" autoComplete="current-password" required autoFocus
          hint="Signed up with an email link and never set a password? Sign out and use “Forgot password” first." />
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy}>{busy ? 'One moment…' : 'Next'}</BigButton>
      </form>
    );
  }

  if (step.kind === 'scan') {
    const secret = new URL(step.uri).searchParams.get('secret') ?? '';
    return (
      <form onSubmit={verify} className="grid gap-4">
        <p className="m-0 text-[15px] text-muted-foreground">Scan this with your authenticator app, then type the 6-digit code it shows.</p>
        <div className="grid justify-items-center gap-2">
          {qr ? <img src={qr} alt="QR code for your authenticator app" width={220} height={220} className="rounded-lg border border-accent bg-white p-2" /> : <div className="size-[220px] rounded-lg bg-secondary" />}
          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer">Can&apos;t scan? Enter this key instead</summary>
            <code className="mt-2 block break-all rounded-md bg-secondary px-3 py-2 font-mono text-foreground">{secret}</code>
          </details>
        </div>
        <Field name="code" label="6-digit code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9 ]{6,7}" required autoFocus />
        {error ? <ErrorLine>{error}</ErrorLine> : null}
        <BigButton disabled={busy}>{busy ? 'Checking…' : 'Turn on 2-step verification'}</BigButton>
      </form>
    );
  }

  return (
    <div className="grid gap-4">
      <p className="m-0 font-medium">2-step verification is on.</p>
      <p className="m-0 text-[15px] text-muted-foreground">Save these backup codes somewhere safe. Each one works once if you lose your phone. You won&apos;t see them again.</p>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 rounded-lg bg-secondary p-4 font-mono text-[15px]">
        {step.backupCodes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <button type="button" onClick={() => navigator.clipboard?.writeText(step.backupCodes.join('\n'))}
        className="justify-self-start text-[15px] font-medium text-violet hover:underline">Copy codes</button>
      <BigButton type="button" onClick={() => { window.location.href = doneHref; }}>{doneLabel}</BigButton>
    </div>
  );
}
