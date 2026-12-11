import type { Metadata } from 'next';
import { AppShell } from '@/components/keyline/app-shell';
import { ReportWorkspace } from '@/components/keyline/report-workspace';

export const metadata: Metadata = { title: 'Sample agent workspace | Keyline', robots: { index: false, follow: false } };

export default function WorkspacePreview() {
  return <AppShell sample user={{ name: 'Alex Chen', email: 'Sample workspace', isBroker: true, demo: false, inbox: 2, approvals: 4 }}>
    <ReportWorkspace preview stats={{ sent: 128, pending: 4, contacts: 143 }} recent={[
      { day: '2026-12-01', count: 24 }, { day: '2026-11-28', count: 18 }, { day: '2026-11-24', count: 11 },
    ]}/>
  </AppShell>;
}
