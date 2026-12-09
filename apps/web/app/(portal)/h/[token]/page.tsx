/**
 * Homeowner link from an email (signed token, same as /u and /p). Signed-in homeowners go straight to /home;
 * everyone else sees a short, read-only summary. Sold data stays behind the account (VOW rules), so none is shown here.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyUnsubToken } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { auth } from '@/lib/auth';
import { Page, Empty } from '@/components/keyline/page';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

interface Summary {
  first_name: string | null; address_line: string | null; unit: string | null; city: string | null;
  low: string | null; high: string | null; as_of: string | null; renewal_month: string | null; agent: string | null;
}
const money = (n: string) => '$' + (Math.round(Number(n) / 1000) * 1000).toLocaleString('en-CA');
const month = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default async function HomeownerLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = verifyUnsubToken(token, process.env.AUTH_SECRET!);
  if (!t) return (
    <Page title="This link has expired" width="sm">
      <Empty title="Ask your agent for a new link" line="For your privacy, these links stop working after a while." />
    </Page>
  );

  if (await auth.api.getSession({ headers: await headers() })) redirect('/home');

  const d = await withOrg(t.o, async (tx) => (await tx.query<Summary>(
    `select c.first_name, p.address_line, p.unit, p.city, v.low::text, v.high::text, v.as_of::text, mp.renewal_month::text,
            (select coalesce(u.full_name, u.email) from users u where u.id = c.assigned_user_id) as agent
     from contacts c
     left join ownerships o on o.contact_id = c.id and o.ended_at is null
     left join properties p on p.id = o.property_id
     left join mortgage_profiles mp on mp.ownership_id = o.id
     left join lateral (select low, high, as_of from valuations where property_id = p.id order by as_of desc limit 1) v on true
     where c.id = $1 and c.status <> 'deleted' limit 1`, [t.c])).rows[0]);
  if (!d) return <Page title="This link has expired" width="sm"><Empty title="Ask your agent for a new link" line="We couldn't find this report." /></Page>;

  return (
    <Page title={`Hi ${d.first_name ?? 'there'}`} subtitle={d.address_line ? `${d.unit ? `${d.unit}-` : ''}${d.address_line}, ${d.city}` : undefined} width="sm">
      {d.low && d.high ? (
        <Card className="grid gap-1 p-6">
          <span className="text-[15px] text-muted-foreground">Your home is likely worth</span>
          <span className="text-3xl font-semibold">{money(d.low)} to {money(d.high)}</span>
          <span className="text-[13px] text-muted-foreground">As of {d.as_of}. This is an estimate, not an appraisal.</span>
        </Card>
      ) : null}
      {d.renewal_month ? (
        <Card className="grid gap-1 p-6">
          <span className="text-[15px] text-muted-foreground">Your mortgage may come up for renewal around</span>
          <span className="text-xl font-semibold">{month(d.renewal_month)}</span>
        </Card>
      ) : null}
      <Button asChild variant="primary" size="lg" block><a href="/sign-in?next=/home">See your full report</a></Button>
      <p className="text-[15px] text-muted-foreground">Questions? {d.agent ?? 'Your agent'} is happy to help.</p>
    </Page>
  );
}
