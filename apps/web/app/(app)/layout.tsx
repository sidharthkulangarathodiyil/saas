import { AppShell } from '@/components/keyline/app-shell';
import { ActivityProvider } from '@/components/keyline/live-activity';
import { activityScopeKey } from '@/lib/activity-page';
import { getActor } from '@/lib/session';
import { getShellUser } from '@/lib/shell-user';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, actor] = await Promise.all([getShellUser(), getActor()]);
  const scope = actor ? activityScopeKey(actor) : null;
  return <AppShell user={user}><ActivityProvider key={scope} scope={scope}>{children}</ActivityProvider></AppShell>;
}
