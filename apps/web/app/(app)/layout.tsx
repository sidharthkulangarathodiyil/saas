import { AppShell } from '@/components/keyline/app-shell';
import { getShellUser } from '@/lib/shell-user';
import { LiveToasts } from '@/components/keyline/live-activity';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell user={await getShellUser()}><LiveToasts />{children}</AppShell>;
}
