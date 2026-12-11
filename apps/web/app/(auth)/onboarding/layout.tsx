/**
 * Onboarding is only for a signed-in person with no brokerage yet.
 * Already in an org → their app. Keyline staff with no org → the admin panel.
 */
import { redirect } from 'next/navigation';
import { getWorkspaceContext, isStaff, WORKSPACE_SELECTION_PATH } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const { session, actor, hasMembership } = await getWorkspaceContext();
  if (!session) redirect('/sign-in?next=/onboarding');
  if (actor) redirect('/today');
  if (hasMembership) redirect(WORKSPACE_SELECTION_PATH);
  if (await isStaff(session.user.id)) redirect('/admin');
  return <>{children}</>;
}
