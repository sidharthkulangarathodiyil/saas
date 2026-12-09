import { withOrg } from '@keyline/db';
import { requireBroker, S, BrokerNav } from '@/lib/broker';
import { complianceLog } from './query';

const F = [['all', 'All'], ['email', 'Emails'], ['sms', 'Texts'], ['call', 'Calls'], ['unsubscribe', 'Unsubscribes'], ['spam', 'Spam reports']];

export default async function BrokerLog({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const a = await requireBroker('compliance.log.read');
  const { k = 'all' } = await searchParams;
  const rows = await withOrg(a.orgId, (tx) => complianceLog(tx, k, 200));
  return (
    <main style={S.main}>
      <BrokerNav />
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div><h1 style={S.h1}>Compliance log</h1><p style={S.sub}>Every message, call and opt-out.</p></div>
        <a href={`/broker/log/export?k=${k}`} style={{ minHeight: 52, padding: '0 22px', borderRadius: 16, background: '#d1006f', color: '#fff', display: 'inline-flex', alignItems: 'center', textDecoration: 'none', fontWeight: 500 }}>Export for an audit</a>
      </header>
      <nav style={S.nav}>{F.map(([v, l]) => <a key={v} href={`?k=${v}`} aria-current={k === v ? 'page' : undefined} style={{ color: k === v ? '#14121f' : '#6d3ff2', textDecoration: 'none' }}>{l}</a>)}</nav>
      <section style={S.card}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['When', 'Agent', 'What', 'Person', 'Detail'].map((h) => <th key={h} style={S.th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td style={S.td}>{r.at.slice(0, 16)}</td><td style={S.td}>{r.agent ?? '—'}</td><td style={S.td}>{r.what}</td><td style={S.td}>{r.person ?? '—'}</td><td style={{ ...S.td, color: '#5c5870' }}>{(r.detail ?? '').slice(0, 80)}</td></tr>)}</tbody>
        </table>
      </section>
    </main>
  );
}
