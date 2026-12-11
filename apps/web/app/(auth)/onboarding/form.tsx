'use client';
import { useActionState, useState } from 'react';
import { Globe, Building2, UserRound } from 'lucide-react';
import { createSoloAccount, type OnboardingState } from './actions';
import { AuthShell, Field, SelectField, BigButton, ErrorLine } from '../ui';

const PROVINCES: [string, string][] = [['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'], ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'],
  ['NS', 'Nova Scotia'], ['NT', 'Northwest Territories'], ['NU', 'Nunavut'], ['ON', 'Ontario'], ['PE', 'Prince Edward Island'], ['QC', 'Quebec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon']];

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);

export function OnboardingForm({ domain }: { domain: string }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(createSoloAccount, {});
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [touched, setTouched] = useState(false);
  const shown = touched ? handle : slug(name);
  const err = (f: string) => (state.field === f ? state.error : undefined);

  return (
    <AuthShell step="Last step" title="Set up your account" sub="This goes on your emails and your homeowner page. Everything except your web address can change later.">
      <form action={action} className="grid gap-7">
        <Section icon={UserRound} title="You">
          <Field name="fullName" label="Your name, as clients know you" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Smith" />
          {err('fullName') ? <ErrorLine>{err('fullName')}</ErrorLine> : null}
        </Section>

        <Section icon={Building2} title="Your brokerage" line="Canada's anti-spam law (CASL) needs the brokerage name and a mailing address at the bottom of every email.">
          <Field name="brokerageName" label="Registered brokerage name" required placeholder="Example Realty Inc., Brokerage" />
          {err('brokerageName') ? <ErrorLine>{err('brokerageName')}</ErrorLine> : null}
          <div className="grid gap-4 sm:grid-cols-[1fr_1.6fr]">
            <SelectField name="province" label="Province" defaultValue="ON">
              {PROVINCES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </SelectField>
            <Field name="mailingAddress" label="Mailing address" required placeholder="100 King St W, Toronto, ON M5X 1A9" autoComplete="street-address" />
          </div>
          {err('mailingAddress') ? <ErrorLine>{err('mailingAddress')}</ErrorLine> : null}
        </Section>

        <Section icon={Globe} title="Your homeowner page" line="Clients sign in here to see their home's value. Your board approves this address, so it can't change later.">
          <Field name="handle" label="Web address" required value={shown} placeholder="jane-smith"
            onChange={(e) => { setTouched(true); setHandle(slug(e.target.value)); }}
            hint={<span>Your page: <strong className="font-medium text-foreground">{domain}/{shown || 'your-name'}</strong></span>} />
          {err('handle') ? <ErrorLine>{err('handle')}</ErrorLine> : null}
        </Section>

        {state.error && !state.field ? <ErrorLine>{state.error}</ErrorLine> : null}
        <BigButton disabled={pending}>{pending ? 'Setting up…' : 'Create my account'}</BigButton>
      </form>
    </AuthShell>
  );
}

function Section({ icon: Icon, title, line, children }: { icon: typeof Globe; title: string; line?: string; children: React.ReactNode }) {
  return (
    <fieldset className="m-0 grid gap-4 border-0 p-0">
      <legend className="mb-1 grid gap-0.5 p-0">
        <span className="flex items-center gap-2 text-base font-semibold"><Icon className="size-[18px] text-violet" />{title}</span>
        {line ? <span className="text-[13px] text-muted-foreground">{line}</span> : null}
      </legend>
      {children}
    </fieldset>
  );
}
