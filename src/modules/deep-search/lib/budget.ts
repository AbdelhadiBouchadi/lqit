import { DEEP_BATCH_MAX, DEEP_ERROR_KEYS, type DeepErrorKey } from "../constants";

export interface DeepBudgetCounts {
  userToday: number;
  userCap: number;
  globalToday: number;
  globalCap: number;
  month: number;
  monthCap: number;
  browserSecondsMonth: number;
  browserSecondsCap: number;
  sessionSeconds: number;
}

// the first cap that stops one more analysis, in the order the user can do something about it
export const budgetBlock = (budget: DeepBudgetCounts): DeepErrorKey | null => {
  if (budget.userToday >= budget.userCap) return DEEP_ERROR_KEYS.userCap;
  if (budget.month >= budget.monthCap) return DEEP_ERROR_KEYS.monthCap;
  if (budget.browserSecondsMonth + budget.sessionSeconds > budget.browserSecondsCap) return DEEP_ERROR_KEYS.monthBudget;
  if (budget.globalToday >= budget.globalCap) return DEEP_ERROR_KEYS.globalCap;
  return null;
};

export const remainingAnalyses = (budget: DeepBudgetCounts) => {
  if (budgetBlock(budget)) return 0;
  const bySeconds = Math.floor((budget.browserSecondsCap - budget.browserSecondsMonth) / Math.max(1, budget.sessionSeconds));
  return Math.max(0, Math.min(budget.userCap - budget.userToday, budget.globalCap - budget.globalToday, budget.monthCap - budget.month, bySeconds));
};

// best score first, the oldest lead on a tie so the choice is stable between two clicks; never more than one batch
export const pickBest = <T extends { id: string; score: number; createdAt: Date }>(leads: readonly T[], analysed: ReadonlySet<string>, count = DEEP_BATCH_MAX) =>
  leads
    .filter((lead) => !analysed.has(lead.id))
    .toSorted((a, b) => b.score - a.score || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, Math.min(count, DEEP_BATCH_MAX)));

// the 15th of next month in Morocco, a date no time zone can push into another month
export const nextMonthOf = (now: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "numeric" }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  // month is 1-based and Date.UTC's is 0-based: this is already next month
  return new Date(Date.UTC(year, month, 15));
};

export const formatClock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

export const elapsedSeconds = (startedAt: Date | string | null, now: Date, limit: number) => {
  if (!startedAt) return 0;
  const start = typeof startedAt === "string" ? new Date(startedAt) : startedAt;
  return Math.min(limit, Math.max(0, Math.floor((now.getTime() - start.getTime()) / 1000)));
};
