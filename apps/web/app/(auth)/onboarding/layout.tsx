/**
 * Onboarding is only for a signed-in person with no brokerage yet.
 * Already in an org → their app. Keyline staff with no org → the admin panel.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getActor, isStaff } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in?next=/onboarding');
  if (await getActor()) redirect('/today');
  if (await isStaff(session.user.id)) redirect('/admin');
  return <>{children}</>;
}
