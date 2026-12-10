import { withOrg } from '@keyline/db';
import { buttonVariants } from '@/components/ui/button';
import { requireBroker, S, BrokerNav } from '@/lib/broker';
import { complianceLog } from './query';

const F = [['all', 'All'], ['email', 'Emails'], ['sms', 'Texts'], ['call', 'Calls'], ['unsubscribe', 'Unsubscribes'], ['spam', 'Spam reports']];

export default async function BrokerLog({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const a = await requireBroker('compliance.log.read');
  const { k = 'all' } = await searchParams;
  const rows = await withOrg(a.orgId, (tx) => complianceLog(tx, k, 200));
  return (
    <main className={S.main}>
      <BrokerNav />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className={S.h1}>Compliance log</h1><p className={S.sub}>Every message, call and opt-out.</p></div>
        <a href={`/broker/log/export?k=${k}`} className={buttonVariants({ variant: 'primary' })}>Export for an audit</a>
      </header>
      <nav className={S.nav}>{F.map(([v, l]) => <a key={v} href={`?k=${v}`} aria-current={k === v ? 'page' : undefined} className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${k === v ? 'bg-ink text-white' : 'bg-muted text-muted-foreground hover:text-foreground'}`}>{l}</a>)}</nav>
      <section className={S.card}>
        <table className="w-full border-collapse">
          <thead><tr>{['When', 'Agent', 'What', 'Person', 'Detail'].map((h) => <th key={h} className={S.th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td className={S.td}>{r.at.slice(0, 16)}</td><td className={S.td}>{r.agent ?? '—'}</td><td className={S.td}>{r.what}</td><td className={S.td}>{r.person ?? '—'}</td><td className={`${S.td} text-muted-foreground`}>{(r.detail ?? '').slice(0, 80)}</td></tr>)}</tbody>
        </table>
      </section>
    </main>
  );
}
