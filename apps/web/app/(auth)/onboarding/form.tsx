'use client';
/**
 * Onboarding in three short steps: You → Your brokerage → Your page. Step 2 searches the brokerage registry as you
 * type; if your brokerage already has a team workspace you choose to ask to join it or use Keyline on your own.
 */
import { useActionState, useEffect, useState, useTransition } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Globe, Building2, UserRound, Search, Check, Plus, Users, BadgeCheck } from 'lucide-react';
import { submitOnboarding, searchBrokerages, type OnboardingState, type BrokerageHit } from './actions';
import { AuthShell, Field, SelectField, BigButton, ErrorLine } from '../ui';
import { cn } from '@/lib/utils';

const PROVINCES: [string, string][] = [['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'], ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'],
  ['NS', 'Nova Scotia'], ['NT', 'Northwest Territories'], ['NU', 'Nunavut'], ['ON', 'Ontario'], ['PE', 'Prince Edward Island'], ['QC', 'Quebec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon']];
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
const TITLES = ['About you', 'Your brokerage', 'Your homeowner page'];

export function OnboardingForm({ domain }: { domain: string }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(submitOnboarding, {});
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [reco, setReco] = useState('');
  const [iAm, setIAm] = useState<'realtor' | 'broker'>('realtor');
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<BrokerageHit[]>([]);
  const [picked, setPicked] = useState<BrokerageHit | null>(null);
  const [adding, setAdding] = useState(false);
  const [path, setPath] = useState<'own' | 'join'>('own');
  const [handle, setHandle] = useState('');
  const [touched, setTouched] = useState(false);
  const [searching, startSearch] = useTransition();
  const shown = touched ? handle : slug(name);
  const err = (f: string) => (state.field === f ? state.error : undefined);

  useEffect(() => {
    if (picked || adding || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => startSearch(async () => setHits(await searchBrokerages(q))), 250);
    return () => clearTimeout(t);
  }, [q, picked, adding]);

  // Server errors jump back to the step that holds the field.
  useEffect(() => {
    const f = state.field;
    if (!f) return;
    setStep(['fullName', 'recoNumber', 'iAm'].includes(f) ? 0 : ['brokerageName', 'brokerageReco', 'borName', 'borEmail', 'province', 'mailingAddress'].includes(f) ? 1 : 2);
  }, [state]);

  const step1ok = name.trim().length >= 2 && /^[0-9A-Za-z-]{4,20}$/.test(reco.trim());
  const step2ok = !!picked || (adding && q.trim().length >= 2);
  const joining = !!picked?.has_team && (path === 'join' || iAm === 'broker');

  return (
    <AuthShell step={`Step ${step + 1} of 3`} title={TITLES[step]!}
      sub={step === 0 ? 'Keyline is for RECO-registered realtors and brokerages.' : step === 1 ? 'Every realtor works under one brokerage. Your clients stay private to you unless you join your brokerage’s team.' : 'Clients sign in here to see their home’s value. Your board approves this address, so it can’t change later.'}>
      <form action={action} className="grid gap-6">
        <div className="flex gap-1.5" aria-hidden>{TITLES.map((t, i) => (
          <span key={t} className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.span className="block h-full rounded-full bg-brand" initial={false} animate={{ width: i <= step ? '100%' : '0%' }} transition={{ duration: reduce ? 0 : 0.4 }} />
          </span>))}
        </div>

        {/* Hidden fields carry every step's answers into one submit. */}
        <input type="hidden" name="fullName" value={name} /><input type="hidden" name="recoNumber" value={reco} /><input type="hidden" name="iAm" value={iAm} />
        <input type="hidden" name="brokerageId" value={picked?.id ?? ''} /><input type="hidden" name="path" value={path} />
        {!adding ? <input type="hidden" name="brokerageName" value={picked?.legal_name ?? ''} /> : null}

        <Pane on={step === 0} reduce={!!reduce}>
              <>
                <Field name="_name" label="Your name, as clients know you" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Smith" />
                {err('fullName') ? <ErrorLine>{err('fullName')}</ErrorLine> : null}
                <Field name="_reco" label="RECO registration number" value={reco} onChange={(e) => setReco(e.target.value)} placeholder="1234567"
                  hint="We check it on RECO’s public register before TREB data switches on." />
                {err('recoNumber') ? <ErrorLine>{err('recoNumber')}</ErrorLine> : null}
                <div role="radiogroup" aria-label="I am" className="grid gap-2 sm:grid-cols-2">
                  {([['realtor', 'A realtor', 'Salesperson or broker working under a brokerage', UserRound], ['broker', 'The broker of record', 'Setting Keyline up for my whole brokerage', Building2]] as const).map(([v, t, d, Icon]) => (
                    <button key={v} type="button" role="radio" aria-checked={iAm === v} onClick={() => setIAm(v)}
                      className={cn('grid gap-1 rounded-lg p-4 text-left ring-inset', iAm === v ? 'bg-secondary ring-2 ring-ink' : 'bg-card ring-1 ring-border hover:bg-muted')}>
                      <span className="flex items-center gap-2 font-semibold"><Icon className="size-4 text-violet" />{t}</span><span className="text-[13px] text-muted-foreground">{d}</span>
                    </button>))}
                </div>
                <BigButton type="button" disabled={!step1ok} onClick={() => setStep(1)}>Continue</BigButton>
              </>
        </Pane>
        <Pane on={step === 1} reduce={!!reduce}>
              <>
                {picked ? (
                  <div className="flex items-center gap-3 rounded-lg bg-secondary p-4">
                    <Building2 className="size-5 text-violet" />
                    <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 font-semibold">{picked.legal_name}{picked.verified ? <BadgeCheck className="size-4 text-success" aria-label="Verified" /> : null}</div>
                      <div className="text-[13px] text-muted-foreground">{picked.reco_number ? `RECO ${picked.reco_number} · ` : ''}{picked.province}</div></div>
                    <button type="button" className="text-sm font-medium text-violet" onClick={() => { setPicked(null); setPath('own'); }}>Change</button>
                  </div>
                ) : (
                  <div className="grid gap-2">
                    <label className="relative block">
                      <span className="mb-1.5 block text-sm font-medium">{adding ? 'Registered brokerage name' : 'Find your brokerage'}</span>
                      {!adding ? <Search className="pointer-events-none absolute bottom-3.5 left-4 size-4 text-muted-foreground" /> : null}
                      <input name={adding ? 'brokerageName' : '_q'} value={q} onChange={(e) => setQ(e.target.value)} placeholder={adding ? 'Example Realty Inc., Brokerage' : 'Brokerage name or RECO number'}
                        className={cn('h-12 w-full rounded-md bg-card pr-4 text-base ring-1 ring-inset ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', adding ? 'pl-4' : 'pl-11')} />
                    </label>
                    {!adding && (hits.length || searching) ? (
                      <ul className="grid gap-1 rounded-lg bg-card p-1 shadow-lift ring-1 ring-border">
                        {hits.map((h) => (
                          <li key={h.id}><button type="button" onClick={() => { setPicked(h); setQ(''); }} className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-muted">
                            <Building2 className="size-4 text-muted-foreground" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.legal_name}</span>
                              <span className="block text-[12px] text-muted-foreground">{h.reco_number ? `RECO ${h.reco_number} · ` : ''}{h.province}{h.has_team ? ' · team on Keyline' : ''}</span></span>
                            {h.verified ? <BadgeCheck className="size-4 text-success" /> : null}</button></li>))}
                        {searching && !hits.length ? <li className="px-3 py-2.5 text-sm text-muted-foreground">Searching…</li> : null}
                      </ul>) : null}
                    {!adding ? <button type="button" onClick={() => setAdding(true)} className="flex w-fit items-center gap-1.5 text-sm font-medium text-violet"><Plus className="size-4" />My brokerage isn’t listed</button> : null}
                  </div>
                )}
                {err('brokerageName') ? <ErrorLine>{err('brokerageName')}</ErrorLine> : null}

                {adding ? (
                  <>
                    <Field name="brokerageReco" label="Brokerage RECO number (optional)" placeholder="1234567" />
                    {iAm === 'realtor' ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field name="borName" label="Broker of record's name" placeholder="Alex Broker" />
                        <Field name="borEmail" type="email" label="Broker of record's email" placeholder="broker@example.ca" hint="They approve your TREB data in PropTx." />
                      </div>) : null}
                    {err('borEmail') ? <ErrorLine>{err('borEmail')}</ErrorLine> : null}
                    <button type="button" onClick={() => { setAdding(false); setQ(''); }} className="w-fit text-sm text-muted-foreground underline">Search again</button>
                  </>) : null}

                {iAm === 'broker' && !picked?.has_team ? (
                  <p className="flex gap-2 rounded-lg bg-secondary p-4 text-[15px]"><BadgeCheck className="size-5 shrink-0 text-violet" />Keyline verifies your brokerage and your broker-of-record registration before you can open the team workspace.</p>
                ) : null}

                {picked?.has_team ? (
                  iAm === 'broker' ? (
                    <p className="flex gap-2 rounded-lg bg-warning-soft p-4 text-[15px]"><Users className="size-5 shrink-0 text-warning" />{picked.legal_name} already has a team on Keyline. We’ll ask its current admin to add you.</p>
                  ) : (
                    <div role="radiogroup" aria-label="How do you want to use Keyline?" className="grid gap-2">
                      {([['join', `Join ${picked.legal_name}'s team`, 'Your broker approves. You share their brand, billing and TREB data.'], ['own', 'Use Keyline on my own', 'A private workspace for your clients. You pay for your seat.']] as const).map(([v, t, d]) => (
                        <button key={v} type="button" role="radio" aria-checked={path === v} onClick={() => setPath(v)}
                          className={cn('flex items-start gap-3 rounded-lg p-4 text-left ring-inset', path === v ? 'bg-secondary ring-2 ring-ink' : 'bg-card ring-1 ring-border hover:bg-muted')}>
                          <span className={cn('mt-0.5 grid size-5 place-items-center rounded-full ring-1', path === v ? 'bg-ink ring-ink' : 'ring-border')}>{path === v ? <Check className="size-3 text-white" /> : null}</span>
                          <span><span className="block font-semibold">{t}</span><span className="text-[13px] text-muted-foreground">{d}</span></span>
                        </button>))}
                    </div>)
                ) : null}

                <div className="grid gap-4 sm:grid-cols-[1fr_1.6fr]">
                  <SelectField name="province" label="Province" defaultValue="ON">{PROVINCES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</SelectField>
                  <Field name="mailingAddress" label="Mailing address" required placeholder="100 King St W, Toronto, ON M5X 1A9" autoComplete="street-address" hint="Goes at the bottom of every email (CASL)." />
                </div>
                {err('mailingAddress') ? <ErrorLine>{err('mailingAddress')}</ErrorLine> : null}
                <div className="grid grid-cols-[auto_1fr] gap-3">
                  <button type="button" onClick={() => setStep(0)} className="h-12 rounded-full px-5 text-sm font-medium ring-1 ring-border hover:bg-muted">Back</button>
                  <BigButton type="button" disabled={!step2ok} onClick={() => setStep(2)}>Continue</BigButton>
                </div>
              </>
        </Pane>
        <Pane on={step === 2} reduce={!!reduce}>
          <Field name="handle" label="Web address" value={shown} placeholder="jane-smith" onChange={(e) => { setTouched(true); setHandle(slug(e.target.value)); }}
            hint={<span className="flex items-center gap-1.5"><Globe className="size-3.5" />{domain}/<strong className="font-medium text-foreground">{shown || 'your-name'}</strong></span>} />
          {err('handle') ? <ErrorLine>{err('handle')}</ErrorLine> : null}
          {state.error && !state.field ? <ErrorLine>{state.error}</ErrorLine> : null}
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <button type="button" onClick={() => setStep(1)} className="h-12 rounded-full px-5 text-sm font-medium ring-1 ring-border hover:bg-muted">Back</button>
            <BigButton disabled={pending || shown.length < 3}>{pending ? 'Setting up…' : joining ? 'Send my request' : iAm === 'broker' ? 'Request brokerage verification' : 'Create my workspace'}</BigButton>
          </div>
        </Pane>
      </form>
    </AuthShell>
  );
}

/** Every step stays mounted (so all answers submit together); only the current one shows, sliding in. */
function Pane({ on, reduce, children }: { on: boolean; reduce: boolean; children: React.ReactNode }) {
  return (
    <motion.div className={cn('grid gap-5', on ? '' : 'hidden')} aria-hidden={!on}
      initial={false} animate={on ? { opacity: 1, x: 0 } : { opacity: 0, x: 16 }} transition={{ duration: reduce ? 0 : 0.22 }}>
      {children}
    </motion.div>
  );
}
