import type { Metadata } from 'next';
import { AppShell } from '@/components/keyline/app-shell';
import { ReportWorkspace } from '@/components/keyline/report-workspace';

export const metadata: Metadata = { title: 'Sample agent workspace | Keyline', robots: { index: false, follow: false } };

export default function WorkspacePreview() {
  const counts = [3,5,4,7,11,8,5,9,13,17,10,8,12,9,14,18,13,8,5,10,12,16,11,8,7,12,9,13,17,21];
  const recent = counts.map((count, i) => {
    const d = new Date('2026-12-10T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + i - (counts.length-1));
    return { day: d.toISOString().slice(0,10), count, opened: Math.round(count * (.34 + (i % 5) * .082)) };
  }).reverse().filter(row => row.count > 0);
  const first = ['Morgan', 'Priya', 'Jordan', 'Maya', 'Jamie', 'Taylor', 'Robin', 'Avery', 'Casey', 'Nadia'];
  const last = ['Ellis', 'Shah', 'Reid', 'Patel', 'Wilson', 'Bennett', 'Clarke', 'Nguyen', 'Martin', 'Singh'];
  const reports = recent.flatMap((row, dayIndex) => Array.from({length: Math.min(row.count, 20)}, (_, i) => {
    const id = `sample-${dayIndex}-${i}`;
    return { id, contactId: id, name: `${first[(i + dayIndex) % first.length]} ${last[(i + 3 * dayIndex + Math.floor(i/10)) % last.length]}`, sentOn: row.day, opened: ((row.count * 2 + dayIndex * 3 + 2 - i) % row.count) < row.opened };
  }));
  const pending = [
    { id:'review-1', name:'Lena Desai', since:'2026-12-08' },
    { id:'review-2', name:'Devon Park', since:'2026-12-09' },
    { id:'review-3', name:'Riley Morgan', since:'2026-12-10' },
  ];
  return <AppShell sample user={{ name: 'Alex Chen', email: 'Sample workspace', isBroker: true, demo: false, inbox: 2, approvals: 4 }}>
    <ReportWorkspace preview asOf="2026-12-10" reports={reports} stats={{ pending: 4 }} pending={pending} recent={recent}/>
  </AppShell>;
}
