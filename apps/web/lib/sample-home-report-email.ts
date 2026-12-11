import { renderHomeReport } from '@keyline/core';
import { sampleHomeReport } from './sample-home-report';

export function sampleHomeReportEmail() {
  const { estimate, market, agent, brokerage, address, locality } = sampleHomeReport;
  return renderHomeReport({
    firstName: 'Morgan', agentName: agent, brokerageName: brokerage, mailingAddress: 'Sample brokerage · Oakville, ON',
    agentEmail: 'agent@example.invalid', address: `${address} · ${locality}`,
    value: { low: estimate.low, mid: estimate.mid, high: estimate.high, basis: `Based on ${estimate.comps} comparable sales.` },
    changePct: estimate.mid / estimate.previous.mid - 1, valuationDate: estimate.asOf,
    areaStory: market.summary,
    portalUrl: '/report-preview', prefsUrl: '#sample-email', unsubscribeUrl: '#sample-email',
    monthLabel: new Intl.DateTimeFormat('en-CA', { month: 'long', timeZone: 'UTC' }).format(new Date(estimate.asOf)),
  }).html;
}
