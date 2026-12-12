import type { LeadFilters } from "../schemas";

// the filter keys only, so the list, the lead page and the export ask with one shape
export const filtersOf = <T extends LeadFilters>({ search, minScore, signals, statuses, icpId, source, searchId, sort }: T): LeadFilters => ({
  search,
  minScore,
  signals,
  statuses,
  icpId,
  source,
  searchId,
  sort,
});

export const hasActiveFilters = (filters: LeadFilters) =>
  Boolean(filters.search || filters.minScore || filters.signals.length || filters.statuses.length || filters.icpId || filters.source || filters.searchId);
