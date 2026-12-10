import type { RunCheck } from "@/lib/trigger-runs";

import { ACTIVE_STATUSES, type LeadSearchStatus, RUN_DEADLINE_MS, RUN_STALE_MS } from "../constants";

interface ActiveRow {
  status: LeadSearchStatus;
  triggerRunId: string | null;
  updatedAt: Date;
}

export type SearchPhase = "settled" | "fresh" | "noRun" | "check" | "expired";

const age = (row: ActiveRow, now: Date) => now.getTime() - row.updatedAt.getTime();

// the task writes after every step, so a quiet active row is the one worth asking Trigger.dev about
export const searchPhase = (row: ActiveRow, now: Date): SearchPhase => {
  if (!ACTIVE_STATUSES.includes(row.status)) return "settled";
  if (age(row, now) < RUN_STALE_MS) return "fresh";
  if (row.triggerRunId === null) return "noRun";
  if (age(row, now) > RUN_DEADLINE_MS) return "expired";
  return "check";
};

// "keep" whenever there is doubt: a row is only ended on proof that its run is gone
export const resolveStaleSearch = (row: ActiveRow, now: Date, run?: RunCheck): "keep" | "failed" | "canceled" => {
  switch (searchPhase(row, now)) {
    case "settled":
    case "fresh":
      return "keep";
    case "noRun":
    case "expired":
      return "failed";
    case "check":
      if (!run || run.kind === "unreachable") return "keep";
      if (run.kind === "missing") return "failed";
      if (run.status === "CANCELED") return "canceled";
      // a finished run writes its own final status; one that finished without it crashed
      return run.isCompleted ? "failed" : "keep";
  }
};
