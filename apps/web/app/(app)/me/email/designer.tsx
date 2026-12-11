'use client';
/** Email designer: colour, photo, phone and sign-off on the left; the real monthly email updating live on the right. */
import { useEffect, useMemo, useState, useTransition } from 'react';
import { motion } from 'motion/react';
import { Check, Monitor, Smartphone } from 'lucide-react';
import { saveEmailBrand } from './actions';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const SWATCHES = ['#d1006f', '#6d3ff2', '#ff6b2c', '#0f766e', '#1d4ed8', '#14121f', '#b91c1c', '#a16207'];

export function EmailDesigner({ initial, canColor }: { initial: { color: string; photo: string; phone: string; signOff: string }; canColor: boolean }) {
  const [v, setV] = useState(initial);
  const [debounced, setDebounced] = useState(initial);
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop');
  const [saved, setSaved] = useState(false), [pending, start] = useTransition();
  useEffect(() => { const t = setTimeout(() => setDebounced(v), 350); return () => clearTimeout(t); }, [v]);
  const src = useMemo(() => `/api/email-preview?${new URLSearchParams({ color: debounced.color, photo: debounced.photo, phone: debounced.phone, signoff: debounced.signOff })}`, [debounced]);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <Card className="grid h-fit content-start gap-5 p-6 lg:sticky lg:top-6">
        <div className="grid gap-2">
          <span className="text-sm font-medium">Colour</span>
          <div className="flex flex-wrap gap-2">{SWATCHES.map((c) => (
            <button key={c} type="button" disabled={!canColor} onClick={() => setV((x) => ({ ...x, color: c }))} aria-label={c}
              className={cn('grid size-9 place-items-center rounded-full ring-offset-2 transition-transform hover:scale-110 disabled:opacity-40', v.color === c && 'ring-2 ring-ink')} style={{ background: c }}>
              {v.color === c ? <Check className="size-4 text-white" /> : null}</button>))}
            <label className={cn('grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full ring-1 ring-border', !canColor && 'pointer-events-none opacity-40')}>
              <input type="color" value={v.color} onChange={set('color')} className="size-12 cursor-pointer border-0 p-0" aria-label="Custom colour" /></label>
          </div>
          {!canColor ? <span className="text-[13px] text-muted-foreground">Your brokerage sets the colour.</span> : null}
        </div>
        <Field label="Photo (https link)"><Input value={v.photo} onChange={set('photo')} placeholder="https://…/headshot.jpg" /></Field>
        <Field label="Phone on emails"><Input value={v.phone} onChange={set('phone')} placeholder="(416) 555-0100" /></Field>
        <Field label="Sign-off"><Input value={v.signOff} onChange={set('signOff')} maxLength={60} placeholder="Talk soon," /></Field>
        <Button variant="primary" size="lg" disabled={pending} onClick={() => start(async () => { await saveEmailBrand(v); setSaved(true); setTimeout(() => setSaved(false), 2500); })}>
          {saved ? <><Check />Saved: every report uses this</> : pending ? 'Saving…' : 'Save my email design'}</Button>
        <p className="text-[13px] text-muted-foreground">The preview uses one of your real clients. Every email includes your brokerage, mailing address and an unsubscribe link (CASL).</p>
      </Card>
      <div className="grid content-start gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Live preview</span>
          <div className="flex gap-1 rounded-full bg-muted p-1">{([['desktop', Monitor], ['phone', Smartphone]] as const).map(([d, Icon]) => (
            <button key={d} onClick={() => setDevice(d)} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium', device === d ? 'bg-card shadow-card' : 'text-muted-foreground')}><Icon className="size-4" />{d === 'desktop' ? 'Desktop' : 'Phone'}</button>))}</div>
        </div>
        <motion.div layout className={cn('mx-auto w-full overflow-hidden rounded-2xl bg-card shadow-lift ring-1 ring-border', device === 'phone' ? 'max-w-[390px]' : 'max-w-[720px]')}>
          <div className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-4 py-2.5"><span className="size-2.5 rounded-full bg-red-400" /><span className="size-2.5 rounded-full bg-amber-400" /><span className="size-2.5 rounded-full bg-emerald-400" /></div>
          <iframe key={src} src={src} title="Email preview" className="h-[1100px] w-full bg-[#f4f2f8]" sandbox="" />
        </motion.div>
      </div>
    </div>
  );
}
