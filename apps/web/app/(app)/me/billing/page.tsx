import { dunningState } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { startCheckout, openPortal } from './actions';
import { AlertTriangle, CheckCircle2, CreditCard } from 'lucide-react';
import { Page } from '@/components/keyline/page';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

const PLANS = [
  { id: 'solo', name: 'Solo', price: '$49', note: 'Up to 300 homes' },
  { id: 'pro', name: 'Pro', price: '$99', note: 'Up to 1,000 homes' },
  { id: 'team', name: 'Team', price: '$79 per agent', note: '3 agents minimum' },
];

export default async function Billing({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const a = await requireActor();
  const { done } = await searchParams;
  const s = await withOrg(a.orgId, async (tx) => (await tx.query<{ plan: string; status: string; home_limit: number; seats: number; current_period_end: string | null; payment_failed_at: Date | null; cancel_at_period_end: boolean; homes: string }>(
    `select s.plan::text, s.status, s.home_limit, s.seats, s.current_period_end::date::text, s.payment_failed_at, s.cancel_at_period_end,
            (select count(*) from ownerships o where o.org_id = $1 and o.ended_at is null) as homes
     from subscriptions s where s.org_id = $1`, [a.orgId])).rows[0]);
  const failedDays = s?.payment_failed_at ? Math.floor((Date.now() - s.payment_failed_at.getTime()) / 86400_000) : null;
  return (
    <Page title="Plan and billing" back={{ href: '/me', label: 'Me' }} width="lg">
      {done ? <p role="status" className="flex items-center gap-2 rounded-lg bg-success-soft px-4 py-3 text-success"><CheckCircle2 className="size-5" />Thanks! Your plan is active (it can take a few seconds to show).</p> : null}
      {failedDays !== null ? (
        <section className="grid gap-3 rounded-lg bg-danger-soft p-5">
          <p className="flex gap-2"><AlertTriangle className="size-5 shrink-0 text-destructive" /><span><strong>We couldn't charge your card.</strong>{' '}
          {dunningState(failedDays) === 'retrying' ? `We'll try again. Reports pause in ${7 - failedDays} days if it still fails.` : 'Reports are paused until your card works.'}</span></p>
          <form action={openPortal}><Button variant="primary"><CreditCard />Update card</Button></form>
        </section>) : null}
      {s && s.status !== 'canceled' && s.plan !== 'free' ? (
        <section className="panel-ink grid gap-4 p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xl font-semibold capitalize">{s.plan}{s.plan === 'team' ? ` · ${s.seats} agents` : ''}</div>
            {s.current_period_end ? <span className="text-sm text-white/70">{s.cancel_at_period_end ? 'Ends' : 'Renews'} {s.current_period_end}</span> : null}
          </div>
          <div className="grid gap-2">
            <div className="flex justify-between text-sm"><span className="text-white/70">Homes used</span><span>{Number(s.homes).toLocaleString('en-CA')} / {s.home_limit.toLocaleString('en-CA')}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (Number(s.homes) / Math.max(1, s.home_limit)) * 100)}%` }} /></div>
          </div>
          <form action={openPortal}><Button className="bg-white text-foreground hover:bg-white/90">Manage billing, receipts or cancel</Button></form>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-3">
          {PLANS.map((p) => (
            <Card key={p.id} className={p.id === 'pro' ? 'ring-2 ring-violet' : undefined}>
              <form action={startCheckout} className="grid h-full content-start gap-3 p-6">
                <input type="hidden" name="plan" value={p.id} />
                <div className="flex items-center justify-between"><span className="text-lg font-semibold">{p.name}</span>{p.id === 'pro' ? <Badge tone="brand">Popular</Badge> : null}</div>
                <div><span className="text-[28px] font-semibold tracking-tight">{p.price.replace(' per agent', '')}</span>
                  <span className="block text-sm text-muted-foreground">{p.price.includes('per agent') ? 'per agent / month + tax' : 'per month + tax'}</span></div>
                <p className="text-[15px] text-muted-foreground">{p.note}</p>
                {p.id === 'team' ? <Input type="number" name="seats" min={3} defaultValue={3} aria-label="Agents" /> : null}
                <Button variant={p.id === 'pro' ? 'primary' : 'secondary'} block className="mt-auto">Choose {p.name}</Button>
              </form>
            </Card>))}
        </section>
      )}
      <p className="text-[13px] text-muted-foreground">Prices in Canadian dollars. Sales tax is added based on your province.</p>
    </Page>
  );
}
