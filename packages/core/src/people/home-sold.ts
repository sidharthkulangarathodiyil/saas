/**
 * When the feed shows a client's home sold, their home report pauses until the agent picks a next step.
 */
export type NextStep = 'moved' | 'buyer' | 'other_agent' | 'stop';

export interface ReportPlan {
  homeReport: 'paused' | 'off' | 'new_address';
  areaReport: boolean;
  savedSearch: boolean;
}

export function onHomeSold(): ReportPlan {
  return { homeReport: 'paused', areaReport: false, savedSearch: false };
}

export function applyNextStep(step: NextStep): ReportPlan {
  switch (step) {
    case 'moved': return { homeReport: 'new_address', areaReport: false, savedSearch: false };
    case 'buyer': return { homeReport: 'off', areaReport: true, savedSearch: true };
    case 'other_agent': return { homeReport: 'off', areaReport: true, savedSearch: false };
    case 'stop': return { homeReport: 'off', areaReport: false, savedSearch: false };
  }
}
