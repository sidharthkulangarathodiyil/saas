import type { Metadata } from 'next';
import { HomeValueReport } from '@/components/keyline/home-value-report';

export const metadata: Metadata = { title: 'Sample home report | Keyline', robots: { index: false, follow: false } };

export default function ReportPreviewPage() {
  return <HomeValueReport
    preview address="24 Cedarfield Lane" locality="Oakville, ON" agent="Alex Chen" brokerage="Cedar & Co. Realty"
    estimate={{ low: 1_420_000, mid: 1_485_000, high: 1_550_000, asOf: '2026-12-01', comps: 8, previous: { mid: 1_469_000, asOf: '2026-11-01' } }}
    market={{ area: 'Oakville · Detached homes', period: 'November 2026',
      summary: 'More detached homes sold than in October, but the typical listing took about four weeks to sell.',
      sales: 38, median: 1_520_000, days: 28,
      history: [{ label: 'June', value: 1_475_000 }, { label: 'July', value: 1_490_000 }, { label: 'August', value: 1_470_000 }, { label: 'September', value: 1_505_000 }, { label: 'October', value: 1_500_000 }, { label: 'November', value: 1_520_000 }] }}
  />;
}
