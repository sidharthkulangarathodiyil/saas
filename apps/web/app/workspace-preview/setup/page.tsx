import type { Metadata } from 'next';
import { AppShell } from '@/components/keyline/app-shell';
import { ReportSetupStudio } from '@/components/keyline/report-setup-studio';

export const metadata: Metadata = { title:'Sample report setup | Keyline', robots:{index:false,follow:false} };
export default async function SampleReportSetup({ searchParams }: { searchParams: Promise<{ fresh?: string }> }) {
  const { fresh } = await searchParams;
  return <AppShell sample user={{name:'Alex Chen',email:'Sample workspace',isBroker:true,demo:false,inbox:0,approvals:0}}>
    <ReportSetupStudio sample canInvite data={fresh === '1' ? {clients:0,linked:0,matching:0,review:0,estimates:0,sent:0} : {clients:128,linked:104,matching:14,review:10,estimates:91,sent:0}}/>
  </AppShell>;
}
