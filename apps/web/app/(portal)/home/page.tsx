/** Homeowner's own report. Pending accounts see a waiting screen; sold data only once approved (VOW). */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Search, MessageCircle, Sparkles, Settings2 } from 'lucide-react';
import { getPool, withOrg, reportCandidateJoins, verifiedReportMatch, usableReportEstimate } from '@keyline/db';
import { auth } from '@/lib/auth';
import { trackPortal } from '@/lib/track';
import { Orb } from '@/components/keyline/orb';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Money, MoneyRange, RangeBar, Reveal } from '@/components/keyline/motion';

export default async function HomeownerHome() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in?next=/home');
  const acct = (await getPool().query<{ org_id: string; contact_id: string; status: string }>(
    'select org_id, contact_id, status from homeowner_accounts_for($1) order by status = $2 desc, id limit 1', [session.user.id, 'approved'])).rows[0];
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
      low: string | null; mid: string | null; high: string | null; as_of: string | null; comps: string | null; agent: string | null;
      prev_mid: string | null; has_address: boolean }>(
    `select c.first_name, (p.id is not null or coalesce(match_job.status in ('pending','done','needs_review'), false)) as has_address,
            case when ${verifiedReportMatch} then p.address_line end as address_line,
            case when ${verifiedReportMatch} then p.unit end as unit,
            case when ${verifiedReportMatch} then p.city end as city,
            case when ${usableReportEstimate} then report_value.low end as low,
            case when ${usableReportEstimate} then report_value.mid end as mid,
            case when ${usableReportEstimate} then report_value.high end as high,
            report_value.as_of::text, report_value.inputs->>'compsUsed' as comps,
            (select coalesce(full_name, email) from users where id = c.assigned_user_id) as agent,
            (select mid from valuations v2 where v2.property_id = p.id
              and v2.as_of between report_value.as_of - 60 and report_value.as_of - 20
              order by as_of desc, created_at desc, id desc limit 1) as prev_mid
     from contacts c ${reportCandidateJoins}
     where c.id = $1 and c.org_id = $2 and c.status = 'active' and c.merged_into is null`, [acct.contact_id, acct.org_id])).rows[0]);
  const change = d?.mid && d.prev_mid ? (Number(d.mid) - Number(d.prev_mid)) / Number(d.prev_mid) : null;
  const count = Number(d?.comps);

  return (
    <Shell>
      <Reveal className="flex items-center gap-3"><Orb size={36} breathe /><span className="text-muted-foreground">Hi {d?.first_name ?? 'there'}</span></Reveal>
      {d?.address_line ? (<>
        <Reveal delay={0.05}><h1 className="text-[28px] font-semibold leading-9 tracking-tight">{d.unit ? `${d.unit}-` : ''}{d.address_line}, {d.city}</h1></Reveal>
        {d.low && d.high && d.mid ? (
          <Reveal delay={0.1}>
            <Card className="grid gap-1 p-6">
              <span className="text-sm text-muted-foreground">Likely worth</span>
              <MoneyRange low={Number(d.low)} high={Number(d.high)} className="text-[30px] font-semibold tracking-tight tabular-nums" />
              <RangeBar low={Number(d.low)} mid={Number(d.mid)} high={Number(d.high)} />
              <span className="mt-3 text-sm text-muted-foreground">Most likely about <Money value={Number(d.mid)} className="font-medium text-foreground" />
                {change !== null && Math.abs(change) >= 0.005 ? <span className={change > 0 ? 'text-success' : 'text-destructive'}> · {change > 0 ? '↑' : '↓'} {(Math.abs(change) * 100).toFixed(1)}% since last month</span> : null}</span>
              <span className="text-[13px] text-muted-foreground">{Number.isSafeInteger(count) && count > 0
                ? `Based on ${count} similar ${count === 1 ? 'home' : 'homes'} sold nearby` : 'Market estimate'} as of {d.as_of}. Not an appraisal.</span>
            </Card>
          </Reveal>
        ) : <Reveal delay={0.1}><Card className="flex items-center gap-4 p-6"><Orb size={40} mood="thinking" /><p>Answer 3 quick questions and we'll work out your value.</p></Card></Reveal>}
        <Reveal delay={0.15} className="grid gap-3">
          <Button asChild variant="primary" size="lg" block><a href="/home/accurate"><Sparkles />Make it more accurate</a></Button>
          <div className="grid grid-cols-2 gap-3">
            <Button asChild variant="secondary" size="lg"><a href="/home/search"><Search />Homes for sale</a></Button>
            <Button asChild variant="secondary" size="lg"><a href="/home/ask"><MessageCircle />Ask {d.agent?.split(' ')[0] ?? 'your agent'}</a></Button>
          </div>
        </Reveal>
      </>) : d?.has_address ? (<>
        <h1 className="text-[28px] font-semibold">Your agent is checking your address</h1>
        <Button asChild variant="secondary" size="lg" block><a href="/home/ask"><MessageCircle />Ask your agent</a></Button>
      </>) : (<>
        <h1 className="text-[28px] font-semibold">Which home is yours?</h1>
        <Button asChild variant="primary" size="lg"><a href="/home/add">Add my home</a></Button>
      </>)}
      <Button asChild variant="secondary" size="lg" block><a href="/home/preferences"><Settings2 />Report delivery</a></Button>
    </Shell>
  );
}
