/** Onboarding. Someone with a pending request to join a brokerage team goes to the waiting page (unless they chose to start on their own). */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from '@keyline/db';
import { auth } from '@/lib/auth';
import { OnboardingForm } from './form';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ own?: string }> }) {
  const { own } = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });
  if (session && !own) {
    const pending = (await getPool().query('select 1 from my_join_requests($1) where status = $2', [session.user.id, 'pending'])).rowCount;
    if (pending) redirect('/onboarding/waiting');
  }
  return <OnboardingForm domain={process.env.APP_DOMAIN?.trim() || 'keyline.ca'} />;
}
