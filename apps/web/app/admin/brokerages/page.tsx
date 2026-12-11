/**
 * Brokerage registry + RECO checks. Realtors waiting for a RECO check can't get TREB data yet, so they sit at the top.
 */
import { BadgeCheck, ExternalLink } from 'lucide-react';
import { adminDb, requireStaff } from '@/lib/admin';
import { Shell, Stat } from '../ui';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { reviewTeamClaim, verifyBrokerage, verifyMember } from './actions';

export const dynamic = 'force-dynamic';

export default async function Brokerages({ searchParams }: { searchParams: Promise<{ q?: string; review?: string }> }) {
  const staff = await requireStaff();
  const canReview = staff.role !== 'readonly';
  const { q = '', review } = await searchParams;
  const reviewMessage: Record<string, string> = {
    approved: 'Brokerage claim approved. The verified broker can now open their workspace.',
    declined: 'Brokerage claim declined.',
    unavailable: 'That claim is no longer available to review.',
    'identity-mismatch': 'Could not approve the claim. Check the independently confirmed email and registration, verify the brokerage, and make sure it doesn’t already have an approved claim or team.',
    'duplicate-registration': 'That registration already belongs to another brokerage entry. Reconcile the registry before approving the claim.',
    'invalid-registration': 'Enter the brokerage’s official registration number.',
  };
  const db = adminDb();
  const pending = (await db.query<{ org_id: string; user_id: string; name: string; email: string; reco: string | null; workspace: string; kind: string; brokerage: string | null; since: string }>(
    `select m.org_id, m.user_id, coalesce(u.full_name, u.email) as name, u.email, m.reco_registration_no as reco, o.name as workspace, o.kind, b.legal_name as brokerage, m.joined_at::date::text as since
     from memberships m join users u on u.id = m.user_id join organizations o on o.id = m.org_id left join brokerages b on b.id = o.brokerage_id
     where m.reco_verified_at is null and m.keyline_role in ('agent','team_lead','broker_of_record') order by m.joined_at limit 100`)).rows;
  const rows = (await db.query<{ id: string; legal_name: string; reco_number: string | null; province: string; bor: string | null; bor_email: string | null; verified: boolean; solo: string; team: string; agents: string }>(
    `select b.id, b.legal_name, b.reco_number, b.province, b.broker_of_record_name as bor, b.broker_of_record_email::text as bor_email, b.verified_at is not null as verified,
            count(o.id) filter (where o.kind = 'solo') as solo, count(o.id) filter (where o.kind = 'brokerage' and not o.is_demo) as team,
            (select count(*) from memberships m join organizations o2 on o2.id = m.org_id where o2.brokerage_id = b.id) as agents
     from brokerages b left join organizations o on o.brokerage_id = b.id
     where ($1 = '' or lower(b.legal_name) like '%' || lower($1) || '%' or b.reco_number = $1)
     group by b.id order by (b.verified_at is null) desc, b.created_at desc limit 200`, [q.trim()])).rows;
  const claims = (await db.query<{ id: string; name: string; email: string; reco: string; brokerage: string; brokerage_reco: string | null; verified: boolean; since: string }>(
    `select c.id, c.claimant_name as name, c.claimant_email::text as email, c.reco_registration_no as reco, b.legal_name as brokerage,
            b.reco_number as brokerage_reco, b.verified_at is not null as verified, c.created_at::date::text as since
     from brokerage_team_claims c join brokerages b on b.id = c.brokerage_id
     where c.status = 'pending' order by c.created_at limit 100`)).rows;
  const unverified = rows.filter((r) => !r.verified).length;

  return (
    <Shell title="Brokerages" sub="Every brokerage once. Workspaces stay private; this list holds no client data.">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Brokerages" value={String(rows.length)} />
        <Stat label="Not verified" value={String(unverified)} tone={unverified ? 'warning' : undefined} />
        <Stat label="Realtors waiting for RECO check" value={String(pending.length)} tone={pending.length ? 'danger' : undefined} note="no TREB data until checked" />
        <Stat label="Team workspaces" value={String(rows.reduce((n, r) => n + Number(r.team), 0))} />
      </div>

      {review && Object.hasOwn(reviewMessage, review) ? <p role="status" className="rounded-lg bg-muted p-3 text-sm">{reviewMessage[review]}</p> : null}
      {claims.length ? (
        <Card className="grid gap-3 p-5">
          <div>
            <h2 className="font-semibold">Brokerage ownership claims ({claims.length})</h2>
            <p className="text-sm text-muted-foreground">Check the official registry and confirm the business email through an independently sourced brokerage contact. A claimant’s own details are not evidence.</p>
          </div>
          {claims.map((claim) => (
            <div className="grid gap-3 rounded-lg bg-muted p-4" key={claim.id}>
              <div>
                <div className="font-medium">{claim.brokerage} {claim.verified ? <Badge tone="brand">Registry verified</Badge> : <Badge>Verify registry first</Badge>}</div>
                <div className="text-sm text-muted-foreground">Claim from {claim.name} · {claim.email} · individual RECO {claim.reco} · brokerage RECO {claim.brokerage_reco ?? 'not given'} · {claim.since}</div>
              </div>
              {canReview ? <div className="flex flex-wrap gap-2">
                {claim.verified ? <form action={reviewTeamClaim} className="flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={claim.id} /><input type="hidden" name="decision" value="approve" />
                  <Input name="confirmedEmail" aria-label="Business email from an independent source" type="email" required placeholder="Confirmed business email" className="h-9 w-56" />
                  <Input name="confirmedReco" aria-label="Independently verified individual registration number" required placeholder="Verified individual RECO" className="h-9 w-44" />
                  <Button size="sm" variant="primary">Approve ownership</Button>
                </form> : null}
                <form action={reviewTeamClaim}>
                  <input type="hidden" name="id" value={claim.id} /><input type="hidden" name="decision" value="decline" />
                  <Button size="sm">Decline</Button>
                </form>
              </div> : null}
            </div>
          ))}
        </Card>
      ) : null}

      {pending.length ? (
        <Card className="grid gap-2 p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">RECO checks waiting</h2>
            <a href="https://www.reco.on.ca/" target="_blank" rel="noreferrer" className="flex items-center gap-1 text-sm font-medium text-violet">Open RECO register<ExternalLink className="size-3.5" /></a></div>
          {pending.map((p) => (
            <form key={p.org_id + p.user_id} action={verifyMember} className="flex flex-wrap items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
              <input type="hidden" name="org" value={p.org_id} /><input type="hidden" name="user" value={p.user_id} /><input type="hidden" name="decision" value="ok" />
              <div className="min-w-0 flex-1"><div className="font-medium">{p.name} <span className="text-sm font-normal text-muted-foreground">· {p.email}</span></div>
                <div className="text-sm text-muted-foreground">RECO {p.reco ?? 'not given'} · {p.brokerage ?? p.workspace} · {p.kind === 'solo' ? 'solo' : 'team'} · since {p.since}</div></div>
              <Button size="sm" variant="primary" disabled={!canReview || !p.reco}>Checked on RECO</Button>
            </form>))}
        </Card>) : null}

      <form className="flex max-w-md gap-2"><Input name="q" defaultValue={q} placeholder="Search name or RECO number" /><Button>Search</Button></form>
      <Card className="overflow-x-auto px-6 py-2">
        <table className="w-full border-collapse text-[15px]">
          <thead><tr>{['Brokerage', 'RECO', 'Broker of record', 'Workspaces', 'People', ''].map((h) => <th key={h} className="border-b border-accent px-2.5 py-3 text-left text-[13px] font-medium text-muted-foreground">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="border-b border-accent px-2.5 py-3"><span className="flex items-center gap-1.5 font-medium">{r.legal_name}{r.verified ? <BadgeCheck className="size-4 text-success" /> : null}</span><span className="text-[13px] text-muted-foreground">{r.province}</span></td>
              <td className="border-b border-accent px-2.5 py-3">{r.reco_number ?? '—'}</td>
              <td className="border-b border-accent px-2.5 py-3">{r.bor ?? '—'}{r.bor_email ? <span className="block text-[13px] text-muted-foreground">{r.bor_email}</span> : null}</td>
              <td className="border-b border-accent px-2.5 py-3">{Number(r.team) ? <Badge tone="brand">Team</Badge> : null} {Number(r.solo) ? <Badge>{r.solo} solo</Badge> : null}</td>
              <td className="border-b border-accent px-2.5 py-3">{r.agents}</td>
              <td className="border-b border-accent px-2.5 py-3">{!r.verified && canReview ? (
                <form action={verifyBrokerage} className="flex gap-2"><input type="hidden" name="id" value={r.id} />
                  <Input name="reco" defaultValue={r.reco_number ?? ''} aria-label="Official brokerage registration" required placeholder="RECO no." className="h-9 w-28" /><Button size="sm">Verify</Button></form>) : <span className={r.verified ? "text-sm text-success" : "text-sm text-muted-foreground"}>{r.verified ? "Verified" : "Not verified"}</span>}</td>
            </tr>))}</tbody>
        </table>
      </Card>
    </Shell>
  );
}
