/**
 * Staff must turn on 2-step verification before the admin panel opens (see requireStaff).
 * Needs only a signed-in staff session, not a brokerage, so staff with no org can finish setup here.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { isStaff } from '@/lib/session';
import { AuthShell } from '@/app/(auth)/ui';
import { TwoFactorSetup } from '@/components/keyline/two-factor-setup';

export const dynamic = 'force-dynamic';

export default async function StaffTwoFactorPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/sign-in?next=/staff-2fa');
  if (!(await isStaff(session.user.id))) redirect('/today');
  if ((session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled) redirect('/admin');
  return (
    <AuthShell title="Turn on 2-step verification" sub="The staff panel can see every account, so it needs a second sign-in step.">
      <TwoFactorSetup doneHref="/admin" doneLabel="Go to the staff panel" />
    </AuthShell>
  );
}
