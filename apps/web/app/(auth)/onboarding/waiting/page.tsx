/** After asking to join a brokerage's team: shows the request and what happens next. */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Clock, CheckCircle2, XCircle } from 'lucide-react';
import { getPool } from '@keyline/db';
import { auth } from '@/lib/auth';
import { getActor } from '@/lib/session';
import { AuthShell, TextLink } from '../../ui';

export const dynamic = 'force-dynamic';

export default async function Waiting() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in');
  if (await getActor()) redirect('/today');
  const rows = (await getPool().query<{ brokerage: string; status: string; created_at: string }>('select brokerage, status, created_at::date::text as created_at from my_join_requests($1)', [session.user.id])).rows;
  const r = rows[0];
  if (!r) redirect('/onboarding');
  const Icon = r.status === 'pending' ? Clock : r.status === 'approved' ? CheckCircle2 : XCircle;
  return (
    <AuthShell title={r.status === 'pending' ? 'Waiting for your broker' : r.status === 'approved' ? 'You’re in' : 'Request not approved'}
      sub={r.status === 'pending' ? `We sent your request to ${r.brokerage} on ${r.created_at}. Check back here for a decision.` : undefined}>
      <div className="flex items-center gap-3 rounded-lg bg-muted p-4">
        <Icon className="size-6 text-violet" />
        <span className="text-[15px]">{r.status === 'pending' ? 'Your request is waiting for the brokerage to review it.' : r.status === 'approved' ? 'Sign in again to open your workspace.' : `${r.brokerage} didn’t approve this request.`}</span>
      </div>
      <p className="text-sm text-muted-foreground">Prefer to start now? <TextLink href="/onboarding?own=1">Use Keyline on my own</TextLink></p>
    </AuthShell>
  );
}
