import type { Metadata } from 'next';
import { HomeValueReport } from '@/components/keyline/home-value-report';
import { sampleHomeReport } from '@/lib/sample-home-report';

export const metadata: Metadata = { title: 'Sample home report | Keyline', robots: { index: false, follow: false } };

export default function ReportPreviewPage() {
  return <HomeValueReport {...sampleHomeReport}/>;
}
