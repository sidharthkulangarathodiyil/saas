import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { getWorkspaceContext } from '@/lib/session';
import { AuthShell, TextLink } from '../../ui';
import { ActivateTeamForm } from './form';

export const dynamic = 'force-dynamic';

export default async function TeamClaim() {
  const { session } = await getWorkspaceContext();
  if (!session) redirect('/sign-in');
  const claim = (await getPool().query<{ id: string; legal_name: string; status: 'pending' | 'approved' | 'declined'; handle: string }>(
    `select c.id, b.legal_name, c.status, c.requested_handle::text as handle
     from brokerage_team_claims c join brokerages b on b.id = c.brokerage_id
     where c.user_id = $1 and c.claimant_email = $2
     order by (c.status = 'approved') desc, (c.status = 'pending') desc, c.created_at desc limit 1`, [session.user.id, session.user.email])).rows[0];
  if (!claim) redirect('/onboarding');
  if (claim.status === 'approved') return (
    <AuthShell title="Your brokerage is verified" sub={`You can now open the team workspace for ${claim.legal_name}.`}>
      <ActivateTeamForm id={claim.id} handle={claim.handle} />
    </AuthShell>
  );
  if (claim.status === 'declined') return (
    <AuthShell title="Brokerage claim not approved" sub={`Keyline could not verify your authority to open a workspace for ${claim.legal_name}.`}>
      <TextLink href="/onboarding?own=1">Return to setup</TextLink>
    </AuthShell>
  );
  return (
    <AuthShell title="Brokerage verification pending" sub={`Keyline will check your broker-of-record registration and business email for ${claim.legal_name}. No team opens until those checks are complete.`}>
      <a href="/onboarding/team-claim" className="w-fit text-sm font-medium text-violet underline">Check status</a>
    </AuthShell>
  );
}
