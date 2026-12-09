'use client';
import { useActionState } from 'react';
import { createSoloAccount, type OnboardingState } from './actions';
import { AuthShell, Field, BigButton, ErrorLine } from '../ui';

export default function OnboardingPage() {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(createSoloAccount, {});
  return (
    <AuthShell title="Set up your account" sub="Two minutes. You can change everything except your web address later.">
      <form action={action} style={{ display: 'grid', gap: 16 }}>
        <Field name="fullName" label="Your name" autoComplete="name" required />
        <Field name="brokerageName" label="Your brokerage (registered name)" required />
        <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 500 }}>
          Province
          <select name="province" defaultValue="ON" style={inputStyle}>
            {['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT'].map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <Field name="mailingAddress" label="Brokerage mailing address (goes at the bottom of every email)" required />
        <Field name="handle" label="Your web address: keyline.ca/…" placeholder="sidharth" required hint="This is your board-approved website address, so it can't change later." />
        {state.error ? <ErrorLine>{state.error}</ErrorLine> : null}
        <BigButton disabled={pending}>{pending ? 'Setting up…' : 'Create my account'}</BigButton>
      </form>
    </AuthShell>
  );
}

const inputStyle = { font: '400 16px/24px Poppins, sans-serif', padding: '14px 16px', borderRadius: 14, border: '1.5px solid #e6e1f0' } as const;
