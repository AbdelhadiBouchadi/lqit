import { type SuggestStatus, SUGGEST_STALE_MS } from "../constants";

export const suggestStaleCutoff = (now: Date) => new Date(now.getTime() - SUGGEST_STALE_MS);

// a run that died without writing back reads as failed, so the list stops polling and offers a retry
export const effectiveSuggestStatus = (
  { status, updatedAt }: { status: SuggestStatus; updatedAt: Date },
  now: Date,
): SuggestStatus => (status === "running" && updatedAt < suggestStaleCutoff(now) ? "failed" : status);
