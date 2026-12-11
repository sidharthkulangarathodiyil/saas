import type { Metadata } from 'next';
import { ReportWorkspace } from '@/components/keyline/report-workspace';

export const metadata: Metadata = { title: 'Sample agent workspace | Keyline', robots: { index: false, follow: false } };

export default function WorkspacePreview() {
  return <ReportWorkspace preview stats={{ sent: 128, pending: 4, contacts: 143 }} last="Dec 1, 2026"/>;
}
