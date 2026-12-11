/** Me: who you're signed in as, and the way to your team, billing and compliance. */
import { headers } from 'next/headers';
import { withOrg } from '@keyline/db';
import { CopyLink } from '@/components/keyline/copy-link';
import { Users, CreditCard, ShieldCheck, ChevronRight, Database, KeyRound, Palette } from 'lucide-react';
import { auth } from '@/lib/auth';
import { requireActor } from '@/lib/session';
import { Page } from '@/components/keyline/page';
import { Card } from '@/components/ui/card';
import { SignOutButton } from './sign-out-button';

const LINKS = [
  { href: '/me/email', icon: Palette, label: 'Your monthly email', line: 'Colour, photo and sign-off, with a live preview' },
  { href: '/me/data', icon: Database, label: 'TREB data', line: 'Connect your PropTx agreements' },
  { href: '/me/team', icon: Users, label: 'Your team', line: 'Invite agents, assistants and viewers' },
  { href: '/me/billing', icon: CreditCard, label: 'Plan and billing', line: 'Your plan, receipts and card' },
  { href: '/me/security', icon: KeyRound, label: 'Security', line: '2-step verification for signing in' },
  { href: '/settings/compliance', icon: ShieldCheck, label: 'Compliance', line: 'Your email footer and the rules we follow' },
] as const;

export default async function MePage() {
  const actor = await requireActor();
  const handle = await withOrg(actor.orgId, async tx => (await tx.query<{handle:string|null}>(
    'select handle from memberships where org_id=$1 and user_id=$2',[actor.orgId,actor.userId])).rows[0]?.handle);
  const base = (process.env.APP_BASE_URL ?? '').replace(/\/$/,'');
  const publicUrl = handle && base ? `${base}/${handle}` : null;
  const session = await auth.api.getSession({ headers: await headers() });
  const user = session?.user;
  return (
    <Page title={user?.name || 'Me'} subtitle={user?.email}>
      <Card className="px-2 py-2">
        {LINKS.map(({ href, icon: Icon, label, line }) => (
          <a key={href} href={href} className="flex items-center gap-4 rounded-lg px-4 py-4 hover:bg-secondary">
            <Icon className="size-6 text-violet" />
            <span className="grid"><span className="font-medium">{label}</span><span className="text-[15px] text-muted-foreground">{line}</span></span>
            <ChevronRight className="ml-auto size-5 text-muted-foreground" />
          </a>
        ))}
      </Card>
      {publicUrl && <section className="grid justify-items-start gap-2 border-t border-border pt-4">
        <h2 className="font-semibold">Homeowner signup link</h2>
        <p className="text-sm text-muted-foreground">Homeowners can request access and choose their report preferences.</p>
        <CopyLink url={publicUrl}/>
      </section>}
      <div><SignOutButton /></div>
    </Page>
  );
}
