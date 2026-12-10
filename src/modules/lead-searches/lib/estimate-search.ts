// extraction and scoring together never exceed half the target: 10 → 5, 20 → 10, 30 → 15
export const aiRequestBudget = (targetCount: number) => Math.ceil(targetCount / 2);

// a first estimate (site checks dominate, PSI four at a time); tune it after real runs
const SECONDS_PER_LEAD = 12;
const FIXED_SECONDS = 30;

export interface SearchEstimate {
  placesCount: number | null;
  aiRequests: number;
  minutes: number;
}

export const estimateSearch = ({ targetCount, placesCount }: { targetCount: number; placesCount: number | null }): SearchEstimate => ({
  placesCount,
  aiRequests: aiRequestBudget(targetCount),
  minutes: Math.max(1, Math.round((FIXED_SECONDS + targetCount * SECONDS_PER_LEAD) / 60)),
});
