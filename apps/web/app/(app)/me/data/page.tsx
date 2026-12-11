/**
 * Connect TREB data: a guided, animated path through the PropTx agreements. The agent (or the broker for the whole
 * brokerage) signs in PropTx naming Keyline as vendor; Keyline shows where each agreement is and what happens next.
 */
import { revalidatePath } from 'next/cache';
import { ExternalLink, Copy, ShieldCheck } from 'lucide-react';
import { FEEDS, stepsDone, canMove, type AgreementStatus, type AgreementFeed } from '@keyline/core';
import { withOrg } from '@keyline/db';
import { requireActor } from '@/lib/session';
import { Page } from '@/components/keyline/page';
import { AgreementFlow } from '@/components/keyline/agreement-flow';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const VENDOR = process.env.KEYLINE_VENDOR_NAME ?? 'Keyline';
const ORDER: AgreementFeed[] = ['dla', 'vow', 'idx'];
const NEXT_LINE: Record<string, string> = {
  not_started: 'Sign this agreement in PropTx, then tell us below.', member_signed: 'Keyline is confirming its vendor terms with PropTx.',
  vendor_signed: 'Your broker of record gets an email from PropTx to approve.', waiting_broker: 'Waiting for your broker of record to approve in PropTx.',
  waiting_proptx: 'Your broker approved. PropTx is issuing the access key.', approved: 'Live. This data is switched on.',
  declined: 'PropTx declined this agreement. We will contact you.', expired: 'This agreement expired. Renew it in PropTx.', paused: 'Paused by Keyline support. We will contact you.' };

async function markSigned(form: FormData) {
  'use server';
  const a = await requireActor();
  const feed = String(form.get('feed')) as AgreementFeed, scope = form.get('scope') === 'brokerage' && a.role === 'broker_of_record' ? 'brokerage' : 'agent';
  if (!ORDER.includes(feed)) return;
  await withOrg(a.orgId, async (tx) => {
    const cur = (await tx.query<{ id: string; status: AgreementStatus }>(`select id, status::text as status from board_agreements where user_id = $1 and feed = $2 order by created_at desc limit 1`, [a.userId, feed])).rows[0];
    if (cur && !canMove(cur.status, 'member_signed', 'agent')) return;
    const id = cur?.id ?? (await tx.query<{ id: string }>(`insert into board_agreements (org_id, user_id, feed, scope, status) values ($1,$2,$3,$4,'not_started') returning id`, [a.orgId, a.userId, feed, scope])).rows[0]!.id;
    await tx.query(`update board_agreements set status = 'member_signed', submitted_at = now(), updated_at = now() where id = $1`, [id]);
    await tx.query(`insert into board_agreement_events (agreement_id, org_id, status, actor) values ($1,$2,'member_signed','agent')`, [id, a.orgId]);
    await tx.query(`insert into audit_log (org_id, actor_user_id, action, target) values ($1,$2,'board_agreement.signed',$3)`, [a.orgId, a.userId, JSON.stringify({ id, feed })]);
  });
  revalidatePath('/me/data');
}

export default async function DataPage() {
  const a = await requireActor();
  const rows = await withOrg(a.orgId, async (tx) => (await tx.query<{ feed: AgreementFeed; status: AgreementStatus; scope: string }>(
    `select distinct on (feed) feed, status::text as status, scope from board_agreements
     where user_id = $1 or scope = 'brokerage' order by feed, (scope = 'brokerage') desc, created_at desc`, [a.userId])).rows);
  const recoOk = await withOrg(a.orgId, async (tx) => (await tx.query<{ ok: boolean }>('select reco_verified_at is not null as ok from memberships where org_id = $1 and user_id = $2', [a.orgId, a.userId])).rows[0]?.ok === true);
  const by = new Map(rows.map((r) => [r.feed, r]));
  const live = rows.filter((r) => r.status === 'approved').length;

  return (
    <Page title="Connect TREB data" back={{ href: '/me', label: 'Me' }} width="lg"
      subtitle={live ? `${live} of 3 connected.` : 'Keyline uses TREB data under agreements you sign with PropTx. It takes about 10 minutes, once.'}>
      {!recoOk ? <p className="rounded-lg bg-warning-soft px-5 py-4 text-[15px]"><b>We’re checking your RECO registration.</b> You can sign the agreements now; TREB data switches on once the check and PropTx approval are both done (usually within one business day).</p> : null}
      <Card className="grid gap-4 p-6 md:grid-cols-[1fr_auto] md:items-center">
        <div className="grid gap-2">
          <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5 text-violet" />How to sign</div>
          <ol className="grid list-decimal gap-1 pl-5 text-[15px] text-muted-foreground">
            <li>Open the PropTx agreements portal and sign in with your PropTx login.</li>
            <li>Choose <b className="text-foreground">New Agreement</b> and pick the agreement type below.</li>
            <li>For vendor, search <b className="text-foreground">{VENDOR}</b> (first time: “My vendor is not in this list” and enter our details).</li>
            <li>Sign, then press <b className="text-foreground">I've signed it</b> here. Your broker of record approves next.</li>
          </ol>
        </div>
        <Button asChild variant="primary" size="lg"><a href="https://syndication.ampre.ca/sso/start" target="_blank" rel="noreferrer">Open PropTx<ExternalLink /></a></Button>
      </Card>

      <div className="grid gap-4">
        {ORDER.map((feed) => {
          const r = by.get(feed), status = (r?.status ?? 'not_started') as AgreementStatus;
          const stalled = ['declined', 'expired', 'paused'].includes(status);
          return (
            <Card key={feed} className="grid gap-5 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><div className="flex items-center gap-2 text-lg font-semibold">{FEEDS[feed].name}{feed === 'idx' ? <Badge>Optional</Badge> : null}</div>
                  <p className="text-[15px] text-muted-foreground">{FEEDS[feed].what}. Unlocks: {FEEDS[feed].unlocks}.</p></div>
                {status === 'approved' ? <Badge tone="success">Live</Badge> : stalled ? <Badge tone="danger">Needs attention</Badge> : status !== 'not_started' ? <Badge tone="warning">In progress</Badge> : null}
              </div>
              <AgreementFlow done={stepsDone(status)} stalled={stalled} />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-[15px]">{NEXT_LINE[status]}</p>
                {status === 'not_started' ? (
                  <form action={markSigned} className="flex gap-2"><input type="hidden" name="feed" value={feed} />
                    {a.role === 'broker_of_record' ? <input type="hidden" name="scope" value="brokerage" /> : null}
                    <Button variant="dark"><Copy />I've signed it</Button></form>) : null}
              </div>
            </Card>
          );
        })}
      </div>
    </Page>
  );
}
