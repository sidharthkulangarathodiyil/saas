/** Existing report links lead to the authenticated homeowner report. Unsubscribe tokens are not credentials. */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyUnsubToken } from '@keyline/core';
import { auth } from '@/lib/auth';
import { Page, Empty } from '@/components/keyline/page';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

export default async function HomeownerLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const secret = process.env.AUTH_SECRET;
  if (!secret || !verifyUnsubToken(token, secret)) return (
    <Page title="This link has expired" width="sm">
      <Empty title="Ask your agent for a new link" line="For your privacy, these links stop working after a while." />
    </Page>
  );

  if (await auth.api.getSession({ headers: await headers() })) redirect('/home');

  return (
    <Page title="Your home report" width="sm">
      <Button asChild variant="primary" size="lg" block><a href="/sign-in?next=/home">Sign in to see your report</a></Button>
    </Page>
  );
}
