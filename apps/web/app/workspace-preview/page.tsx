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
  const counts = [1,0,2,0,4,2,0,3,1,4,0,2,3,1,0,5,1,2,0,4,6,4,2,3,8,0,8,11,18,24];
  const recent = counts.map((count, i) => {
    const d = new Date('2026-12-10T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + i - (counts.length-1));
    return { day: d.toISOString().slice(0,10), count, opened: Math.round(count * (.34 + (i % 5) * .082)) };
  }).reverse().filter(row => row.count > 0);
  return <AppShell sample user={{ name: 'Alex Chen', email: 'Sample workspace', isBroker: true, demo: false, inbox: 2, approvals: 4 }}>
    <ReportWorkspace preview asOf="2026-12-10" reports={reports} stats={{ sent: counts.reduce((a,b)=>a+b,0), pending: 4, contacts: 143 }} recent={recent}/>
  </AppShell>;
}
