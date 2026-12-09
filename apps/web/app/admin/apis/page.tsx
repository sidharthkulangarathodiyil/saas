/**
 * Outside services: is each one set up, how much is it used, how often does it fail, what will it cost.
 * Unit prices are estimates (USD unless noted); change them in PRICES or with env API_PRICE_<PROVIDER>_<OP>.
 */
import { adminDb, requireStaff } from '@/lib/admin';
import { serverHealth } from '@/lib/hostinger';
import { Shell, Stat, Table } from '../ui';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export const dynamic = 'force-dynamic';

const SERVICES = [
  { id: 'proptx', name: 'PropTx (TREB data)', env: ['PROPTX_VOW_TOKEN'], quota: null },
  { id: 'google', name: 'Google Maps', env: ['GOOGLE_MAPS_API_KEY'], quota: null },
  { id: 'postmark', name: 'Postmark (email)', env: ['EMAIL_PROVIDER_API_KEY'], quota: Number(process.env.POSTMARK_MONTHLY_QUOTA ?? 50000) },
  { id: 'twilio', name: 'Twilio (texts)', env: ['SMS_PROVIDER_API_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_MESSAGING_SERVICE_SID'], quota: null },
  { id: 'stripe', name: 'Stripe (billing)', env: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'], quota: null },
  { id: 'hostinger', name: 'Hostinger (server health)', env: ['HOSTINGER_API_TOKEN', 'HOSTINGER_VM_ID'], quota: null },
] as const;

// Estimated cost per billable unit, USD. Postmark is plan-based (shown against quota instead).
const PRICES: Record<string, number> = { 'google.geocode': 0.005, 'twilio.sms.send': 0.016 };
const price = (p: string, op: string) => Number(process.env[`API_PRICE_${p}_${op}`.toUpperCase().replace(/\./g, '_')] ?? PRICES[`${p}.${op}`] ?? 0);

export default async function Apis() {
  await requireStaff();
  const [usage, today, health] = await Promise.all([
    adminDb().query<{ provider: string; operation: string; calls: string; units: string; failures: string; avg_ms: string; last_error: string | null; last_error_at: string | null }>(
      `select provider, operation, sum(calls) as calls, sum(units) as units, sum(failures) as failures,
              round(sum(total_ms)::numeric / nullif(sum(calls), 0)) as avg_ms, max(last_error) as last_error, max(last_error_at)::text as last_error_at
       from api_usage_daily where day >= date_trunc('month', current_date) group by provider, operation order by provider, operation`),
    adminDb().query<{ provider: string; calls: string; failures: string }>(
      `select provider, sum(calls) as calls, sum(failures) as failures from api_usage_daily where day = current_date group by provider`),
    serverHealth().catch((e: Error) => ({ error: e.message }) as const),
  ]);
  const byProvider = new Map<string, typeof usage.rows>();
  for (const r of usage.rows) byProvider.set(r.provider, [...(byProvider.get(r.provider) ?? []), r]);
  const todayMap = new Map(today.rows.map((r) => [r.provider, r]));
  const totalCost = usage.rows.reduce((s, r) => s + Number(r.units) * price(r.provider, r.operation), 0);

  return (
    <Shell title="APIs and server" sub="This month so far. Costs are estimates from usage; check each provider's bill for exact amounts.">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Estimated usage cost, this month" value={`$${totalCost.toFixed(2)}`} note="Metered services only (Google, Twilio)" />
        <Stat label="Calls today" value={today.rows.reduce((s, r) => s + Number(r.calls), 0).toLocaleString('en-CA')} />
        <Stat label="Failed calls today" value={today.rows.reduce((s, r) => s + Number(r.failures), 0)} tone={today.rows.some((r) => Number(r.failures)) ? 'warning' : 'success'} />
        <Stat label="Services set up" value={`${SERVICES.filter((s) => s.env.every((e) => process.env[e])).length} of ${SERVICES.length}`} />
      </div>

      <Card>
        <CardHeader><CardTitle>Server (Hostinger VPS)</CardTitle></CardHeader>
        <CardContent>
          {health === null ? <p className="text-muted-foreground">Add HOSTINGER_API_TOKEN and HOSTINGER_VM_ID to the server settings to see CPU, memory and disk here.</p>
            : 'error' in health ? <p className="text-destructive">Couldn't reach Hostinger: {health.error}</p>
            : (<div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <Stat label="State" value={health.state} tone={health.state === 'running' ? 'success' : 'danger'} />
                <Stat label="Plan" value={health.plan} note={`${health.cpus} CPU · ${Math.round(health.memoryMb / 1024)} GB · ${Math.round(health.diskMb / 1024)} GB disk`} />
                {Object.entries(health.latest).slice(0, 3).map(([k, v]) => {
                  const pct = v.unit === '%' ? v.value : null;
                  return <Stat key={k} label={k.replace(/_/g, ' ')} value={pct !== null ? `${pct.toFixed(0)}%` : `${Math.round(v.value).toLocaleString('en-CA')} ${v.unit}`} tone={pct !== null && pct > 85 ? 'danger' : pct !== null && pct > 70 ? 'warning' : undefined} />;
                })}
              </div>)}
        </CardContent>
      </Card>

      <Table head={['Service', 'Set up', 'Today', 'This month', 'Failure rate', 'Avg speed', 'Est. cost', 'Last error']}>
        {SERVICES.map((svc) => {
          const ops = byProvider.get(svc.id) ?? [];
          const calls = ops.reduce((s, r) => s + Number(r.calls), 0), units = ops.reduce((s, r) => s + Number(r.units), 0), fails = ops.reduce((s, r) => s + Number(r.failures), 0);
          const ms = ops.length ? Math.round(ops.reduce((s, r) => s + Number(r.avg_ms ?? 0) * Number(r.calls), 0) / Math.max(1, calls)) : null;
          const cost = ops.reduce((s, r) => s + Number(r.units) * price(r.provider, r.operation), 0);
          const configured = svc.env.every((e) => process.env[e]);
          const rate = calls ? (fails / calls) * 100 : 0;
          const lastErr = ops.filter((o) => o.last_error).sort((a, b) => (b.last_error_at ?? '').localeCompare(a.last_error_at ?? ''))[0];
          const t = todayMap.get(svc.id);
          return (
            <tr key={svc.id}>
              <td className="font-medium">{svc.name}<div className="text-[13px] font-normal text-muted-foreground">{ops.map((o) => `${o.operation}: ${Number(o.units).toLocaleString('en-CA')}`).join(' · ')}</div></td>
              <td>{configured ? <Badge tone="success">Yes</Badge> : <Badge tone="warning" title={`Missing: ${svc.env.filter((e) => !process.env[e]).join(', ')}`}>Missing key</Badge>}</td>
              <td>{t ? Number(t.calls).toLocaleString('en-CA') : 0}</td>
              <td>{units.toLocaleString('en-CA')}{svc.quota ? <div className={`text-[13px] ${units / svc.quota > 0.8 ? 'text-destructive' : 'text-muted-foreground'}`}>{Math.round((units / svc.quota) * 100)}% of {svc.quota.toLocaleString('en-CA')} plan</div> : null}</td>
              <td>{calls ? <Badge tone={rate > 5 ? 'danger' : rate > 1 ? 'warning' : 'success'}>{rate.toFixed(1)}%</Badge> : '—'}</td>
              <td>{ms !== null ? `${ms} ms` : '—'}</td>
              <td>{cost ? `$${cost.toFixed(2)}` : '—'}</td>
              <td className="max-w-[220px] text-[13px] text-destructive">{lastErr ? `${lastErr.last_error?.slice(0, 90)} (${lastErr.last_error_at?.slice(5, 16)})` : ''}</td>
            </tr>);
        })}
      </Table>
      <p className="text-[13px] text-muted-foreground">Keys are never shown here, only whether they're set. Change keys in the server's .env, then run <code>keyline restart</code>.</p>
    </Shell>
  );
}
