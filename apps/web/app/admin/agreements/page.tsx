/**
 * PropTx data agreements across every account: where each one is stuck, what is about to expire, and the one
 * action that moves it. Data only switches on when a key verifies (or an owner overrides with a reason).
 */
import { FEEDS, stepsDone, daysToExpiry, type AgreementStatus, type AgreementFeed } from '@keyline/core';
import { adminDb, requireStaff } from '@/lib/admin';
import { Shell, Stat } from '../ui';
import { AgreementFlow } from '@/components/keyline/agreement-flow';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { moveAgreement, saveDetails, setKeyAndVerify, overrideApprove } from './actions';

export const dynamic = 'force-dynamic';

interface Row {
  id: string; org: string; org_id: string; agent: string | null; feed: AgreementFeed; scope: string; status: AgreementStatus; reason: string | null;
  ref: string | null; bor: string | null; expires: string | null; verified: string | null; verify_error: string | null; has_key: boolean; updated: string;
  events: { status: string; note: string | null; actor: string; at: string }[] | null;
}
const TONE: Partial<Record<AgreementStatus, 'success' | 'warning' | 'danger' | 'neutral'>> = { approved: 'success', waiting_broker: 'warning', waiting_proptx: 'warning', declined: 'danger', expired: 'danger', paused: 'danger' };
const LABEL: Record<AgreementStatus, string> = { not_started: 'Not started', member_signed: 'Agent signed', vendor_signed: 'Keyline confirmed', waiting_broker: 'Waiting for broker',
  waiting_proptx: 'Waiting for PropTx', approved: 'Live', declined: 'Declined', expired: 'Expired', paused: 'Paused' };
const NEXT: Partial<Record<AgreementStatus, [string, string]>> = {
  member_signed: ['vendor_signed', 'Confirm vendor terms signed'], vendor_signed: ['waiting_broker', 'Mark sent to broker'], waiting_broker: ['waiting_proptx', 'Broker approved'] };

export default async function Agreements({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const s = await requireStaff();
  const { f = 'open' } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const rows = (await adminDb().query<Row>(
    `select b.id, o.name as org, o.id as org_id, coalesce(u.full_name, u.email) as agent, b.feed, b.scope, b.status::text as status, b.status_reason as reason,
            b.proptx_ref as ref, b.broker_of_record as bor, b.expires_at::text as expires, b.verified_at::text as verified, b.verify_error,
            exists (select 1 from board_agreement_keys k where k.agreement_id = b.id) as has_key, b.updated_at::date::text as updated,
            (select json_agg(json_build_object('status', e.status, 'note', e.note, 'actor', e.actor, 'at', to_char(e.at, 'YYYY-MM-DD HH24:MI')) order by e.at desc)
               from (select * from board_agreement_events where agreement_id = b.id order by at desc limit 4) e) as events
     from board_agreements b join organizations o on o.id = b.org_id left join users u on u.id = b.user_id
     where ($1 = 'all') or ($1 = 'open' and b.status not in ('approved')) or ($1 = 'live' and b.status = 'approved')
        or ($1 = 'expiring' and b.status = 'approved' and b.expires_at <= current_date + 30)
     order by (b.status = 'approved'), b.updated_at desc limit 300`, [f])).rows;
  const counts = (await adminDb().query<{ live: string; open: string; broker: string; expiring: string }>(
    `select count(*) filter (where status = 'approved') as live, count(*) filter (where status <> 'approved') as open,
            count(*) filter (where status = 'waiting_broker') as broker, count(*) filter (where status = 'approved' and expires_at <= current_date + 30) as expiring
     from board_agreements`)).rows[0]!;
  const tabs = [['open', 'In progress'], ['live', 'Live'], ['expiring', 'Expiring soon'], ['all', 'All']];

  return (
    <Shell title="Data agreements" sub="PropTx DLA, VOW and IDX agreements naming Keyline as vendor. Board data reaches an account only while its agreement is live.">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Live" value={counts.live} tone="success" note="data switched on" />
        <Stat label="In progress" value={counts.open} />
        <Stat label="Waiting for a broker" value={counts.broker} tone={Number(counts.broker) ? 'warning' : undefined} />
        <Stat label="Expiring in 30 days" value={counts.expiring} tone={Number(counts.expiring) ? 'danger' : undefined} />
      </div>
      <nav className="flex w-fit gap-1 rounded-full bg-muted p-1">{tabs.map(([v, l]) => (
        <a key={v} href={`?f=${v}`} aria-current={f === v ? 'page' : undefined} className={`rounded-full px-4 py-2 text-sm font-medium ${f === v ? 'bg-card shadow-card' : 'text-muted-foreground hover:text-foreground'}`}>{l}</a>))}</nav>

      {rows.length === 0 ? <Card className="p-10 text-center text-muted-foreground">Nothing here. Agreements appear when an agent starts "Connect TREB data" in their account.</Card> : null}
      <div className="grid gap-4">
        {rows.map((r) => {
          const days = daysToExpiry(r.expires, today), next = NEXT[r.status];
          const stalled = ['declined', 'expired', 'paused'].includes(r.status);
          return (
            <Card key={r.id} className="grid gap-5 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><span className="text-lg font-semibold">{r.org}</span>
                    <Badge>{FEEDS[r.feed]?.name ?? r.feed}</Badge><Badge>{r.scope === 'brokerage' ? 'Whole brokerage' : r.agent ?? 'Agent'}</Badge></div>
                  <p className="mt-1 text-sm text-muted-foreground">{FEEDS[r.feed]?.unlocks}{r.ref ? ` · PropTx #${r.ref}` : ''}{r.bor ? ` · Broker: ${r.bor}` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  {days !== null && r.status === 'approved' ? <Badge tone={days <= 30 ? 'danger' : 'neutral'}>{days < 0 ? 'Expired' : `Renews in ${days} days`}</Badge> : null}
                  <Badge tone={TONE[r.status] ?? 'neutral'}>{LABEL[r.status]}</Badge>
                </div>
              </div>
              <AgreementFlow done={stepsDone(r.status)} stalled={stalled} />
              {r.verify_error && r.status !== 'approved' ? <p className="rounded-md bg-danger-soft px-4 py-2.5 text-sm text-destructive">Key check failed: {r.verify_error}</p> : null}
              {r.reason && stalled ? <p className="text-sm text-muted-foreground">Reason: {r.reason}</p> : null}

              <details className="group rounded-lg bg-muted/60 p-4">
                <summary className="cursor-pointer text-sm font-medium">Manage{r.events?.length ? ` · last: ${r.events[0]!.status.replace('_', ' ')} ${r.events[0]!.at}` : ''}</summary>
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <form action={saveDetails} className="grid gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <Input name="ref" defaultValue={r.ref ?? ''} placeholder="PropTx agreement number" aria-label="PropTx agreement number" />
                    <Input name="bor" defaultValue={r.bor ?? ''} placeholder="Broker of record" aria-label="Broker of record" />
                    <Input name="expires" type="date" defaultValue={r.expires ?? ''} aria-label="Expiry date" />
                    <Button size="sm">Save details</Button>
                  </form>
                  <div className="grid content-start gap-3">
                    {next ? <form action={moveAgreement}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="to" value={next[0]} />
                      <Button size="sm" variant="dark">{next[1]}</Button></form> : null}
                    {s.role === 'owner' ? (
                      <form action={setKeyAndVerify} className="grid gap-2">
                        <input type="hidden" name="id" value={r.id} />
                        <Input name="token" type="password" autoComplete="off" placeholder={r.has_key ? 'Key saved (paste a new one to replace)' : 'Paste the PropTx access key'} aria-label="PropTx access key" />
                        <Button size="sm" variant="primary">Save key and test it</Button>
                        <span className="text-[12px] text-muted-foreground">Encrypted at rest. If PropTx accepts it, data switches on automatically.</span>
                      </form>) : null}
                    <form action={moveAgreement} className="flex gap-2"><input type="hidden" name="id" value={r.id} />
                      <select name="to" aria-label="Set status" className="h-10 rounded-sm bg-card px-3 text-sm ring-1 ring-inset ring-border">
                        <option value="paused">Pause data</option><option value="declined">Declined by PropTx</option><option value="expired">Expired</option></select>
                      <Input name="note" placeholder="Reason" className="h-10" /><Button size="sm">Set</Button></form>
                    {s.role === 'owner' && r.status !== 'approved' ? (
                      <form action={overrideApprove} className="flex gap-2"><input type="hidden" name="id" value={r.id} />
                        <Input name="reason" placeholder="Override reason (PropTx email ref…)" className="h-10" /><Button size="sm" variant="danger">Override</Button></form>) : null}
                  </div>
                </div>
                {r.events?.length ? <ol className="mt-4 grid gap-1 border-t border-border pt-3 text-[13px] text-muted-foreground">
                  {r.events.map((e, i) => <li key={i}>{e.at} · {e.actor} · {e.status.replace('_', ' ')}{e.note ? ` — ${e.note}` : ''}</li>)}</ol> : null}
              </details>
            </Card>
          );
        })}
      </div>
    </Shell>
  );
}
