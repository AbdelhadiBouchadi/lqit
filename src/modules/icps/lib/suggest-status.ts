import {
  DAILY_ICP_SUGGEST_CAP_PER_USER,
  SUGGEST_DEADLINE_MS,
  SUGGEST_POLL_MS,
  SUGGEST_SLOW_POLL_MS,
  SUGGEST_STALE_MS,
  type SuggestStatus,
} from "../constants";

export interface SuggestRow {
  status: SuggestStatus;
  runId: string | null;
  updatedAt: Date;
}

// what runs.retrieve told us; "unreachable" is any error other than a 404
export type RunCheck =
  | { kind: "found"; status: string; isCompleted: boolean; isSuccess: boolean }
  | { kind: "missing" }
  | { kind: "unreachable" };

export type SuggestPhase = "settled" | "fresh" | "noRun" | "check" | "expired";

const age = (row: SuggestRow, now: Date) => now.getTime() - row.updatedAt.getTime();

// which question the server must answer before it can say what a «running» row means
export const suggestPhase = (row: SuggestRow, now: Date): SuggestPhase => {
  if (row.status !== "running") return "settled";
  if (age(row, now) < SUGGEST_STALE_MS) return "fresh";
  if (row.runId === null) return "noRun";
  if (age(row, now) > SUGGEST_DEADLINE_MS) return "expired";
  return "check";
};

// a canceled run isn't «completed» for the sdk, yet it will never write back
const isDead = (run: Extract<RunCheck, { kind: "found" }>) => run.isCompleted || run.status === "CANCELED";

export const resolveSuggestStatus = (row: SuggestRow, now: Date, run?: RunCheck): SuggestStatus => {
  switch (suggestPhase(row, now)) {
    case "settled":
      return row.status;
    case "fresh":
      return "running";
    case "noRun":
    case "expired":
      return "failed";
    case "check":
      if (!run || run.kind === "unreachable") return "running";
      if (run.kind === "missing") return "failed";
      if (!isDead(run)) return "running";
      return run.isSuccess ? "idle" : "failed";
  }
};

export interface SuggestCap {
  day: string | null;
  count: number;
}

export const suggestsLeftToday = ({ day, count }: SuggestCap, today: string) =>
  day === today ? Math.max(DAILY_ICP_SUGGEST_CAP_PER_USER - count, 0) : DAILY_ICP_SUGGEST_CAP_PER_USER;

// mirrors the claim's SET: a new Morocco day starts the count again
export const claimedCap = ({ day, count }: SuggestCap, today: string): SuggestCap => ({
  day: today,
  count: day === today ? count + 1 : 1,
});

// mirrors the SET of every write that ends a run as failed
export const givenBackCap = ({ day, count }: SuggestCap): SuggestCap => ({ day, count: Math.max(count - 1, 0) });

// mirrors the claim's WHERE, to name the reason when it matched no row
export const getSuggestRefusal = (
  state: SuggestCap & { status: SuggestStatus },
  today: string,
): "alreadyRunning" | "dailyLimit" | null => {
  if (state.status === "running") return "alreadyRunning";
  if (suggestsLeftToday(state, today) === 0) return "dailyLimit";
  return null;
};

// fast while a run should be done in seconds, slow while the server waits on Trigger.dev
export const suggestPollInterval = (
  data: { status: SuggestStatus; runningSince: Date | null } | undefined,
  now: Date,
): number | false => {
  if (data?.status !== "running") return false;
  const since = data.runningSince?.getTime() ?? now.getTime();
  return now.getTime() - since < SUGGEST_STALE_MS ? SUGGEST_POLL_MS : SUGGEST_SLOW_POLL_MS;
};

// decided once, on the first loaded state: a later empty list (last card dismissed) must not start a run
export const shouldAutoSuggest = ({
  status,
  itemCount,
  remainingToday,
}: {
  status: SuggestStatus;
  itemCount: number;
  remainingToday: number;
}) => status === "idle" && itemCount === 0 && remainingToday > 0;
