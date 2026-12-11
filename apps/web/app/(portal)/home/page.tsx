/** Homeowner's own report. Pending accounts see a waiting screen; sold data only once approved (VOW). */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool, withOrg } from '@keyline/db';
import { auth } from '@/lib/auth';
import { trackPortal } from '@/lib/track';
import { Orb } from '@/components/keyline/orb';
import { Button } from '@/components/ui/button';
import { HomeValueReport } from '@/components/keyline/home-value-report';

export default async function HomeownerHome() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in?next=/home');
  const acct = (await getPool().query<{ org_id: string; contact_id: string; status: string }>(
    'select org_id, contact_id, status from homeowner_accounts_for($1) order by status = $2 desc limit 1', [session.user.id, 'approved'])).rows[0];
  const Shell = ({ children }: { children: React.ReactNode }) => <main className="mx-auto grid max-w-xl gap-5 px-5 py-10">{children}</main>;

  if (!acct) return <Shell><Orb size={56} breathe /><h1 className="text-[28px] font-semibold">No home report yet</h1><p className="text-muted-foreground">Open your agent's link to get started.</p></Shell>;
  if (acct.status !== 'approved') return (
    <Shell>
      <Orb size={72} mood="thinking" />
      <h1 className="text-[28px] font-semibold">Almost there</h1>
      <p className="text-[17px] text-muted-foreground">Your agent checks each new account, usually the same day. We'll email you when your report is ready.</p>
    </Shell>);

  await trackPortal(acct.org_id, acct.contact_id, '/home');
  const d = await withOrg(acct.org_id, async (tx) => (await tx.query<{ first_name: string | null; address_line: string | null; unit: string | null; city: string | null;
      low: string | null; mid: string | null; high: string | null; as_of: string | null; comps: number | null; agent: string | null; brokerage: string | null; prev_mid: string | null; prev_as_of: string | null }>(
    `select c.first_name, p.address_line, p.unit, p.city, v.low, v.mid, v.high, v.as_of::text, (v.inputs->>'compsUsed')::int as comps,
            (select coalesce(full_name, email) from users where id = c.assigned_user_id) as agent,
            org.brokerage_name as brokerage, prev.mid as prev_mid, prev.as_of::text as prev_as_of
     from contacts c join organizations org on org.id = c.org_id left join ownerships o on o.contact_id = c.id and o.ended_at is null left join properties p on p.id = o.property_id
     left join lateral (select * from valuations where property_id = p.id order by as_of desc limit 1) v on true
     left join lateral (select mid, as_of from valuations where property_id = p.id and as_of < v.as_of order by as_of desc limit 1) prev on true
     where c.id = $1 limit 1`, [acct.contact_id])).rows[0]);
  if (!d?.address_line) return <Shell>
    <h1 className="text-[28px] font-semibold">Which home is yours?</h1>
    <Button asChild variant="primary" size="lg"><a href="/home/add">Add my home</a></Button>
  </Shell>;

  return <HomeValueReport
    address={d.unit ? `${d.unit}-${d.address_line}` : d.address_line}
    locality={d.city ?? undefined}
    agent={d.agent ?? 'Your agent'}
    brokerage={d.brokerage ?? undefined}
    estimate={d.low && d.mid && d.high && d.as_of ? {
      low: Number(d.low), mid: Number(d.mid), high: Number(d.high), asOf: d.as_of, comps: d.comps ?? undefined,
      previous: d.prev_mid && d.prev_as_of ? { mid: Number(d.prev_mid), asOf: d.prev_as_of } : undefined,
    } : undefined}
    agentHref="/home/ask"
    detailsHref="/home/accurate"
  />;
}
