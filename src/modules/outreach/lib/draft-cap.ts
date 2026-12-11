import { DRAFT_DEADLINE_MS, type DraftStatus } from "../constants";

export interface DraftCapState {
  day: string | null;
  count: number;
}

// the count belongs to the day it was taken on; a new Morocco day starts from zero
export const draftsLeftToday = ({ day, count }: DraftCapState, today: string, cap: number) =>
  day === today ? Math.max(cap - count, 0) : cap;

// mirrors the WHERE of the claim, to say why it matched no row
export const canClaimDraft = (state: DraftCapState, today: string, cap: number) => draftsLeftToday(state, today, cap) > 0;

// what the claim writes: the counter restarts on a new day
export const claimedState = (state: DraftCapState, today: string): DraftCapState => ({
  day: today,
  count: state.day === today ? state.count + 1 : 1,
});

// a failed draft gives its attempt back, once, and only to the day that spent it
export const givenBackState = (state: DraftCapState, spentOn: string): DraftCapState =>
  state.day === spentOn ? { day: state.day, count: Math.max(state.count - 1, 0) } : state;

// past its run's deadline a drafting row has nothing left to wait for
export const isLostDraft = (draft: { status: DraftStatus; updatedAt: Date }, now: Date) =>
  draft.status === "drafting" && now.getTime() - draft.updatedAt.getTime() > DRAFT_DEADLINE_MS;
