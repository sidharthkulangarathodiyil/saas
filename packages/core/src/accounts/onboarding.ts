/**
 * Where a new person lands. Workspaces are private data boundaries; the brokerage registry is shared identity.
 *  - realtor, brokerage has a team workspace, chose to join  -> join request (broker approves)
 *  - broker,  brokerage already has a team workspace           -> join request (its admin approves; no second team)
 *  - realtor otherwise                                         -> own solo workspace
 *  - broker otherwise                                          -> request staff verification before creating a brokerage team
 */
export type OnboardingPath = 'join_request' | 'solo_workspace' | 'team_claim';
export function onboardingPath(iAm: 'realtor' | 'broker', brokerageHasTeam: boolean, choice: 'own' | 'join'): OnboardingPath {
  if (brokerageHasTeam && (iAm === 'broker' || choice === 'join')) return 'join_request';
  return iAm === 'broker' ? 'team_claim' : 'solo_workspace';
}
