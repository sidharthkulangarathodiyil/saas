import { withOrg } from '@keyline/db';
import { requireBroker, S, BrokerNav } from '@/lib/broker';

export default async function BrokerHome() {
  const a = await requireBroker('compliance.log.read');
  const k = await withOrg(a.orgId, async (tx) => (await tx.query<{ agents: string; connected: string; waiting: string; sent: string; complaints: string; homeowners: string; paused: string }>(
    `select (select count(*) from memberships where org_id = $1 and keyline_role in ('agent','team_lead')) as agents,
            (select count(*) from board_agreements where status = 'approved') as connected,
            (select count(*) from board_agreements where status = 'waiting_broker') as waiting,
            (select count(*) from messages where direction = 'outbound' and channel = 'email' and created_at > now() - interval '30 days') as sent,
            (select count(*) from consent_withdrawals where source = 'spam_complaint' and requested_at > now() - interval '30 days') as complaints,
            (select count(*) from homeowner_accounts where status = 'approved') as homeowners,
            (select count(*) from sending_health where state = 'paused') as paused`, [a.orgId])).rows[0]!);
  const sent = Number(k.sent), rate = sent ? (Number(k.complaints) / sent) * 100 : 0;
  const tiles: [string, string, string][] = [
    ['Agents', k.agents, ''], ['Board data connected', k.connected, `${k.waiting} waiting for you`],
    ['Emails, last 30 days', sent.toLocaleString('en-CA'), `${rate.toFixed(2)}% spam reports`], ['Homeowners signed in', k.homeowners, ''],
  ];
  return (
    <main className={S.main}>
      <BrokerNav />
      <h1 className={S.h1}>Your brokerage</h1>
      <p className={S.sub}>{Number(k.waiting) ? `${k.waiting} board agreements are waiting for your approval in PropTx.` : 'Nothing needs you right now.'}{Number(k.paused) ? ` ${k.paused} agent's emails are paused.` : ''}</p>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map(([t, v, s]) => <div key={t} className="rounded-xl bg-card p-5 shadow-card"><div className="text-sm text-muted-foreground">{t}</div><div className="mt-1 text-[30px] font-semibold tracking-tight">{v}</div><div className="text-[13px] text-muted-foreground">{s}</div></div>)}
      </div>
    </main>
  );
}
