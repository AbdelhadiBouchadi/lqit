import { APP_TIME_ZONE } from "@/constants";

import { DAILY_DRAFT_CAP_PER_USER, type DraftStatus } from "../constants";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// the cap resets at midnight in Morocco, not UTC; en-CA formats as YYYY-MM-DD, what a postgres date wants
export const moroccoDay = (now: Date): string => dayFormat.format(now);

interface CapState {
  draftStatus: DraftStatus;
  draftDay: string | null;
  draftCount: number;
}

export const draftsLeftToday = ({ draftDay, draftCount }: Omit<CapState, "draftStatus">, today: string) =>
  draftDay === today ? Math.max(DAILY_DRAFT_CAP_PER_USER - draftCount, 0) : DAILY_DRAFT_CAP_PER_USER;

// mirrors the WHERE of the conditional update, to name the reason when it matched no row
export const getDraftRefusal = (state: CapState, today: string): "drafting" | "dailyLimit" | null => {
  if (state.draftStatus === "drafting") return "drafting";
  if (draftsLeftToday(state, today) === 0) return "dailyLimit";
  return null;
};
