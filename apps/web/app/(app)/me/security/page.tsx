/** Me → Security: turn on 2-step verification for any signed-in member. */
import { headers } from 'next/headers';
import { ShieldCheck } from 'lucide-react';
import { auth } from '@/lib/auth';
import { requireActor } from '@/lib/session';
import { Page } from '@/components/keyline/page';
import { Card } from '@/components/ui/card';
import { TwoFactorSetup } from '@/components/keyline/two-factor-setup';

export const dynamic = 'force-dynamic';

export default async function SecurityPage() {
  await requireActor();
  const session = await auth.api.getSession({ headers: await headers() });
  const on = !!(session?.user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled;
  return (
    <Page title="Security" subtitle="2-step verification">
      <Card className="grid max-w-lg gap-4 p-6">
        {on ? (
          <p className="m-0 flex items-center gap-3 font-medium"><ShieldCheck className="size-6 text-violet" />2-step verification is on. You&apos;ll enter a code from your authenticator app when you sign in.</p>
        ) : (
          <TwoFactorSetup doneHref="/me" doneLabel="Back to Me" />
        )}
      </Card>
    </Page>
  );
}
