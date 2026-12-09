import { dunningState } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { startCheckout, openPortal } from './actions';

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
  const btn = { minHeight: 52, padding: '0 22px', borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer' } as const;
  return (
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 20 }}>
      <a href="/me" style={{ color: '#6d3ff2', textDecoration: 'none', fontWeight: 500 }}>← Me</a>
      <h1 style={{ margin: 0, fontSize: 32 }}>Plan and billing</h1>
      {done ? <p role="status" style={{ margin: 0, color: '#0b5e41' }}>Thanks! Your plan is active (it can take a few seconds to show).</p> : null}
      {failedDays !== null ? (
        <section style={{ background: '#fdecef', borderRadius: 18, padding: 18 }}>
          <strong>We couldn't charge your card.</strong>{' '}
          {dunningState(failedDays) === 'retrying' ? `We'll try again. Reports pause in ${7 - failedDays} days if it still fails.` : 'Reports are paused until your card works.'}
          <form action={openPortal} style={{ marginTop: 10 }}><button style={btn}>Update card</button></form>
        </section>) : null}
      {s && s.status !== 'canceled' && s.plan !== 'free' ? (
        <section style={{ background: '#fff', borderRadius: 24, padding: 24, display: 'grid', gap: 8, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
          <div style={{ fontSize: 20, fontWeight: 600, textTransform: 'capitalize' }}>{s.plan}{s.plan === 'team' ? ` · ${s.seats} agents` : ''}</div>
          <div style={{ color: '#5c5870' }}>{Number(s.homes).toLocaleString('en-CA')} of {s.home_limit.toLocaleString('en-CA')} homes used</div>
          {s.current_period_end ? <div style={{ color: '#5c5870' }}>{s.cancel_at_period_end ? 'Ends' : 'Renews'} on {s.current_period_end}</div> : null}
          <form action={openPortal}><button style={btn}>Manage billing, receipts or cancel</button></form>
        </section>
      ) : (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
          {PLANS.map((p) => (
            <form key={p.id} action={startCheckout} style={{ background: '#fff', borderRadius: 24, padding: 22, display: 'grid', gap: 8, boxShadow: '0 8px 24px rgba(59,10,87,.06)' }}>
              <input type="hidden" name="plan" value={p.id} />
              <div style={{ fontSize: 18, fontWeight: 600 }}>{p.name}</div>
              <div style={{ fontSize: 26, fontWeight: 600 }}>{p.price}<span style={{ fontSize: 14, color: '#5c5870' }}> /month + tax</span></div>
              <div style={{ color: '#5c5870' }}>{p.note}</div>
              {p.id === 'team' ? <input type="number" name="seats" min={3} defaultValue={3} aria-label="Agents" style={{ padding: 10, borderRadius: 12, border: '1.5px solid #e6e1f0' }} /> : null}
              <button style={btn}>Choose {p.name}</button>
            </form>))}
        </section>
      )}
      <p style={{ margin: 0, color: '#5c5870', fontSize: 13 }}>Prices in Canadian dollars. Sales tax is added based on your province.</p>
    </main>
  );
}
