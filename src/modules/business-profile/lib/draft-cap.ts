import { APP_TIME_ZONE } from "@/constants";

import { DAILY_DRAFT_CAP_PER_USER, type DraftStatus, STALE_CLAIM_MS } from "../constants";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// the cap resets at midnight in Morocco, not UTC; en-CA formats as YYYY-MM-DD, what a postgres date wants
export const moroccoDay = (now: Date): string => dayFormat.format(now);

interface ClaimState {
  draftStatus: DraftStatus;
  draftRunId: string | null;
  updatedAt: Date;
}

export const staleClaimCutoff = (now: Date) => new Date(now.getTime() - STALE_CLAIM_MS);

export const isStaleClaim = ({ draftStatus, draftRunId, updatedAt }: ClaimState, now: Date) =>
  draftStatus === "drafting" && draftRunId === null && updatedAt < staleClaimCutoff(now);

export const isDraftRunning = (state: ClaimState, now: Date) => state.draftStatus === "drafting" && !isStaleClaim(state, now);

interface CapState extends ClaimState {
  draftDay: string | null;
  draftCount: number;
}

export const draftsLeftToday = ({ draftDay, draftCount }: Pick<CapState, "draftDay" | "draftCount">, today: string) =>
  draftDay === today ? Math.max(DAILY_DRAFT_CAP_PER_USER - draftCount, 0) : DAILY_DRAFT_CAP_PER_USER;

// mirrors the WHERE of the conditional update, to name the reason when it matched no row
export const getDraftRefusal = (state: CapState, today: string, now: Date): "drafting" | "dailyLimit" | null => {
  if (isDraftRunning(state, now)) return "drafting";
  if (draftsLeftToday(state, today) === 0) return "dailyLimit";
  return null;
};
