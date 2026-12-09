import { redirect } from 'next/navigation';
import { can, type Action, type Actor } from '@keyline/core';
import { requireActor } from './session';

/** Brokerage console guard: broker of record (and office managers where allowed). */
export async function requireBroker(action: Action): Promise<Actor> {
  const a = await requireActor();
  if (!can(a, action)) redirect('/today');
  return a;
}

export const S = {
  main: { maxWidth: 1000, margin: '0 auto', padding: '48px 32px', fontFamily: 'Poppins, system-ui, sans-serif', color: '#14121f', display: 'grid', gap: 20 },
  h1: { margin: 0, fontSize: 32, fontWeight: 600 },
  sub: { margin: 0, color: '#5c5870', fontSize: 17 },
  card: { background: '#fff', borderRadius: 24, padding: '8px 24px', boxShadow: '0 1px 2px rgba(59,10,87,.05),0 8px 24px rgba(59,10,87,.06)' },
  th: { fontSize: 13, fontWeight: 500, color: '#5c5870', textAlign: 'left', padding: '12px 10px', borderBottom: '1px solid #efebf8' },
  td: { fontSize: 15, padding: '14px 10px', borderBottom: '1px solid #efebf8' },
  nav: { display: 'flex', gap: 16, flexWrap: 'wrap', fontWeight: 500 },
} as const;

export function BrokerNav() {
  const l = [['/broker', 'Overview'], ['/broker/agents', 'Agents'], ['/broker/approvals', 'Approvals'], ['/broker/brand', 'Brand'], ['/broker/log', 'Compliance log']];
  return <nav aria-label="Brokerage" style={S.nav}>{l.map(([h, t]) => <a key={h} href={h} style={{ color: '#6d3ff2', textDecoration: 'none' }}>{t}</a>)}</nav>;
}
