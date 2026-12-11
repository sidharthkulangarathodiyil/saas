import { redirect } from 'next/navigation';
import { ArrowRight, Building2, UserRound } from 'lucide-react';
import { AuthShell, ErrorLine, TextLink } from '../../ui';
import { getWorkspaceContext, isStaff } from '@/lib/session';
import { openWorkspace } from './actions';

export const dynamic = 'force-dynamic';

export default async function WorkspaceSelector({ searchParams }: { searchParams: Promise<{ unavailable?: string }> }) {
  const [{ session, workspaces, actor, hasMembership }, { unavailable }] = await Promise.all([getWorkspaceContext(), searchParams]);
  if (!session) redirect('/sign-in?next=/workspace/select');
  if (!workspaces.length) {
    if (await isStaff(session.user.id)) redirect('/admin');
    if (!hasMembership) redirect('/onboarding');
    return <AuthShell title="Workspace unavailable" sub="You don’t currently have access to an active workspace. Ask your workspace administrator to check your access.">
      <TextLink href="/">Back to Keyline</TextLink>
    </AuthShell>;
  }

  return (
    <AuthShell title="Choose a workspace" sub="Each workspace keeps its clients, reports and settings separate.">
      {unavailable === '1' ? <ErrorLine>That workspace is no longer available to you. Choose another below.</ErrorLine> : null}
      <ul className="grid gap-2">
        {workspaces.map((workspace) => {
          const Icon = workspace.kind === 'brokerage' ? Building2 : UserRound;
          return <li key={workspace.orgId}>
            <form action={openWorkspace}>
              <button type="submit" name="workspace" value={workspace.orgId}
                className="group flex w-full items-center gap-4 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-foreground/30 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-secondary text-violet"><Icon className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{workspace.name}</span>
                  <span className="block text-sm text-muted-foreground">{workspace.kind === 'brokerage' ? 'Brokerage team' : 'Private workspace'}{actor?.orgId === workspace.orgId ? ' · Current' : ''}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
              </button>
            </form>
          </li>;
        })}
      </ul>
    </AuthShell>
  );
}
