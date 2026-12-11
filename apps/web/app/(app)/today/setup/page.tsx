import { can } from '@keyline/core';
import { ReportSetupStudio } from '@/components/keyline/report-setup-studio';
import { requireActor } from '@/lib/session';
import { readReportSetup } from '@/lib/report-setup';

export default async function AgentReportSetup() {
  const actor=await requireActor();
  const data=await readReportSetup(actor);
  return <ReportSetupStudio data={data} canInvite={can(actor,'team.invite')}/>;
}
