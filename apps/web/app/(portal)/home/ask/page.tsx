/** Ask my agent: lands in the agent's Replies and Today. */
import { redirect } from 'next/navigation';
import { withOrg } from '@keyline/db';
import { requireHomeowner } from '@/lib/homeowner';

async function send(form: FormData) {
  'use server';
  const h = await requireHomeowner('/home/ask');
  const body = String(form.get('body') ?? '').trim().slice(0, 2000);
  if (!body) redirect('/home/ask');
  await withOrg(h.orgId, (tx) => tx.query(
    `insert into messages (org_id, contact_id, user_id, channel, direction, author, body, status) values ($1,$2,$3,'email','inbound','homeowner',$4,'received')`,
    [h.orgId, h.contactId, h.agentUserId, body]));
  redirect('/home/ask?sent=1');
}

export default async function Ask({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  await requireHomeowner('/home/ask');
  const { sent } = await searchParams;
  return (
    <main style={{ maxWidth: 520, margin: '0 auto', padding: '40px 22px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 16 }}>
      <a href="/home" style={{ color: '#6d3ff2', textDecoration: 'none', fontWeight: 500 }}>← My home</a>
      {sent ? <><h1 style={{ margin: 0, fontSize: 26 }}>Sent ✓</h1><p style={{ color: '#5c5870' }}>Your agent will get back to you soon.</p></> : (
        <form action={send} style={{ display: 'grid', gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 26 }}>Ask your agent</h1>
          <textarea name="body" rows={5} required maxLength={2000} placeholder="Is now a good time to sell?" style={{ font: '400 16px Poppins, sans-serif', padding: 14, borderRadius: 14, border: '1.5px solid #e6e1f0' }} />
          <button style={{ minHeight: 56, borderRadius: 16, border: 0, background: '#d1006f', color: '#fff', font: '500 16px Poppins, sans-serif', cursor: 'pointer' }}>Send</button>
        </form>)}
    </main>
  );
}
