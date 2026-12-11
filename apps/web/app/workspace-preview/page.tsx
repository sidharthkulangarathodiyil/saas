import type { Metadata } from 'next';
import { AppShell } from '@/components/keyline/app-shell';
import { ReportWorkspace } from '@/components/keyline/report-workspace';

export const metadata: Metadata = { title: 'Sample agent workspace | Keyline', robots: { index: false, follow: false } };

export default function WorkspacePreview() {
  const reports = [
    {name: 'Morgan Ellis', sentOn: '2026-12-10', opened: true},
    {name: 'Priya Shah', sentOn: '2026-12-10', opened: false},
    {name: 'Jordan Reid', sentOn: '2026-12-09', opened: true},
    {name: 'Maya Patel', sentOn: '2026-12-09', opened: true},
    {name: 'Jamie Wilson', sentOn: '2026-12-08', opened: false},
    {name: 'Taylor Bennett', sentOn: '2026-12-08', opened: false},
    {name: 'Robin Clarke', sentOn: '2026-12-07', opened: true},
  ].map((report, i) => ({...report, id: `sample-${i}`, contactId: `sample-${i}`}));
  return <AppShell sample user={{ name: 'Alex Chen', email: 'Sample workspace', isBroker: true, demo: false, inbox: 2, approvals: 4 }}>
    <ReportWorkspace preview asOf="2026-12-10" reports={reports} stats={{ sent: 128, pending: 4, contacts: 143 }} recent={[
      { day: '2026-12-10', count: 24 }, { day: '2026-12-09', count: 18 }, { day: '2026-12-08', count: 11 }, { day: '2026-12-07', count: 8 },
    ]}/>
  </AppShell>;
}
