import type { Metadata } from 'next';
import { HomeValueReport } from '@/components/keyline/home-value-report';
import { sampleHomeReport } from '@/lib/sample-home-report';

export const metadata: Metadata = { title: 'Sample home report | Keyline', robots: { index: false, follow: false } };

export default function ReportPreviewPage() {
  return <>
    <nav aria-label="Sample report format" className="mx-auto flex max-w-[900px] justify-end gap-3 px-5 pt-5 text-sm text-[#235d49]">
      <span aria-current="page" className="font-semibold">Web report</span><a className="underline underline-offset-4" href="/report-preview/email">Email sample</a>
    </nav>
    <HomeValueReport {...sampleHomeReport}/>
  </>;
}
