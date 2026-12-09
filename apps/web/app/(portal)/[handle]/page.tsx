/** An agent's public portal: keyline.ca/<handle>. Also the VOW website address on their board agreement. */
import { notFound } from 'next/navigation';
import { getPool } from '@keyline/db';
import { JoinForm } from './join-form';

export default async function AgentPortal({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  if (!/^[a-z][a-z0-9-]{2,29}$/.test(handle)) notFound();
  const r = await getPool().query<{ full_name: string; brokerage_name: string | null }>('select full_name, brokerage_name from agent_by_handle($1)', [handle]);
  const a = r.rows[0];
  if (!a) notFound();
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#fbfaff', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', padding: 24 }}>
      <div style={{ maxWidth: 440, width: '100%', display: 'grid', gap: 18 }}>
        <p style={{ margin: 0, color: '#5c5870' }}>{a.full_name}, REALTOR® · {a.brokerage_name}</p>
        <h1 style={{ margin: 0, fontSize: 32, lineHeight: '40px', fontWeight: 600 }}>What's your home worth today?</h1>
        <p style={{ margin: 0, color: '#5c5870', fontSize: 16 }}>Get a free monthly report on your home and the homes selling around you.</p>
        <JoinForm handle={handle} />
        <p style={{ margin: 0, fontSize: 12, color: '#5c5870' }}>Sold prices are shown only to registered clients, as board rules require. {a.full_name} approves each account.</p>
      </div>
    </main>
  );
}
