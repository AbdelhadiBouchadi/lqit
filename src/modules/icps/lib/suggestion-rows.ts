import type { SuggestCap, SuggestRow } from "./suggest-status";

export interface SuggestionProfileState extends SuggestRow, SuggestCap {
  confirmedAt: Date | null;
}

export interface SuggestionJoinRow<T> {
  profile: SuggestionProfileState;
  // null on the one row a profile without suggestions gives back from the left join
  icp: T | null;
}

export const mapSuggestionRows = <T>(rows: readonly SuggestionJoinRow<T>[]) => ({
  profile: rows[0]?.profile ?? null,
  items: rows.flatMap((row) => (row.icp ? [row.icp] : [])),
});
