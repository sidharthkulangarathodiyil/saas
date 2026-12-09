/** Inbox Pass: one tap = express consent to the agent's emails, then help saving the sender. No sign-in. */
import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { getPool, withOrg } from '@keyline/db';

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const WORDING = (agent: string, brokerage: string | null) =>
  `Yes, ${agent}${brokerage ? ` at ${brokerage}` : ''} can email me my home report and market updates. I can unsubscribe any time.`;

async function confirm(form: FormData) {
  'use server';
  const { rateLimit } = await import('@/lib/rate-limit');
  if (!(await rateLimit('pass', 10))) throw new Error('Too many attempts. Please wait a minute.');
  const token = String(form.get('token'));
  const p = (await getPool().query<{ id: string; org_id: string; contact_id: string; agent_name: string; brokerage: string | null }>('select * from inbox_pass_by_token($1)', [hash(token)])).rows[0];
  if (!p) redirect(`/pass/${token}`);
  await withOrg(p.org_id, async (tx) => {
    await tx.query(`update inbox_passes set confirmed_at = coalesce(confirmed_at, now()) where id = $1`, [p.id]);
    await tx.query(`insert into consents (org_id, contact_id, channel, basis, basis_date, evidence) values ($1,$2,'email','express',current_date,$3)`,
      [p.org_id, p.contact_id, JSON.stringify({ source: 'inbox_pass', inbox_pass_id: p.id, wording: WORDING(p.agent_name, p.brokerage) })]);
  });
  redirect(`/pass/${token}?done=1`);
}

export default async function InboxPass({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const { done } = await searchParams;
  const p = (await getPool().query<{ agent_name: string; brokerage: string | null; confirmed: boolean }>('select agent_name, brokerage, confirmed from inbox_pass_by_token($1)', [hash(token)])).rows[0];
  const from = `${process.env.REPORT_EMAIL_FROM_LOCAL ?? 'reports'}@${process.env.REPORT_EMAIL_DOMAIN ?? 'mail.keyline.ca'}`;
  const shell = { maxWidth: 440, margin: '0 auto', padding: '40px 22px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 14 } as const;
  if (!p) return <main style={shell}><h1 style={{ fontSize: 24 }}>This link has expired</h1><p style={{ color: '#5c5870' }}>Ask your agent for a new one.</p></main>;
  if (done || p.confirmed) return (
    <main style={shell}>
      <h1 style={{ margin: 0, fontSize: 26 }}>You're in ✓</h1>
      <p style={{ margin: 0, fontSize: 16 }}>One last step so it never lands in spam: save <strong>{from}</strong> as a contact.</p>
      <details><summary style={{ cursor: 'pointer', fontWeight: 500 }}>Gmail</summary><p style={{ color: '#5c5870' }}>Open any email from {p.agent_name}, tap their name, then "Add to contacts".</p></details>
      <details><summary style={{ cursor: 'pointer', fontWeight: 500 }}>Outlook</summary><p style={{ color: '#5c5870' }}>Settings → Mail → Junk email → Safe senders → add {from}.</p></details>
      <details><summary style={{ cursor: 'pointer', fontWeight: 500 }}>iPhone Mail</summary><p style={{ color: '#5c5870' }}>Open the email, tap the sender, then "Add to VIP".</p></details>
    </main>);
  return (
    <main style={shell}>
      <h1 style={{ margin: 0, fontSize: 28 }}>Get your home report from {p.agent_name}</h1>
      <form action={confirm} style={{ display: 'grid', gap: 12 }}>
        <input type="hidden" name="token" value={token} />
        <p style={{ margin: 0, fontSize: 15 }}>{WORDING(p.agent_name, p.brokerage)}</p>
        <button style={{ minHeight: 56, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer' }}>Yes, send it to me</button>
      </form>
    </main>);
}
