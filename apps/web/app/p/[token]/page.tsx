/** Email preferences (from "Change how often" in every email). Same signed token as unsubscribe. */
import { redirect } from 'next/navigation';
import { verifyUnsubToken } from '@keyline/core';
import { withOrg } from '@keyline/db';

async function save(form: FormData) {
  'use server';
  const token = String(form.get('token')), every = Number(form.get('every'));
  const p = verifyUnsubToken(token, process.env.AUTH_SECRET!);
  if (!p || ![1, 3, 6, 12].includes(every)) redirect(`/p/${token}?e=1`);
  await withOrg(p.o, (tx) => tx.query('update contacts set report_every_months = $2 where id = $1', [p.c, every]));
  redirect(`/p/${token}?saved=1`);
}

export default async function Prefs({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { token } = await params;
  const { saved } = await searchParams;
  const ok = verifyUnsubToken(token, process.env.AUTH_SECRET!);
  const btn = { minHeight: 52, borderRadius: 14, border: '1.5px solid #e6e1f0', background: '#fff', font: '500 15px Poppins, sans-serif', cursor: 'pointer' } as const;
  return (
    <main style={{ maxWidth: 460, margin: '0 auto', padding: '48px 22px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 14 }}>
      {!ok ? <h1 style={{ fontSize: 24 }}>This link has expired</h1> : saved ? <h1 style={{ fontSize: 24 }}>Saved ✓</h1> : (
        <form action={save} style={{ display: 'grid', gap: 10 }}>
          <h1 style={{ margin: 0, fontSize: 26 }}>How often would you like your report?</h1>
          <input type="hidden" name="token" value={token} />
          {[[1, 'Every month'], [3, 'Every 3 months'], [6, 'Every 6 months'], [12, 'Once a year']].map(([v, l]) => <button key={v} name="every" value={v} style={btn}>{l}</button>)}
          <a href={`/u/${token}`} style={{ color: '#5c5870', textAlign: 'center', marginTop: 8 }}>Unsubscribe from all emails</a>
        </form>)}
    </main>
  );
}
