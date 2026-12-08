import "server-only";

import { ApiError, runs } from "@trigger.dev/sdk";
import { and, eq, sql } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles } from "@/database/schema";

import { resolveSuggestStatus, type RunCheck, type SuggestRow, suggestPhase } from "../lib/suggest-status";

// only the run that was read can be ended: a newer claim never matches
export const sameRunningRun = (userId: string, runId: string | null) =>
  and(
    eq(businessProfiles.userId, userId),
    eq(businessProfiles.icpSuggestStatus, "running"),
    sql`${businessProfiles.icpSuggestRunId} is not distinct from ${runId}`,
  );

// the status guard makes it match once per run, so the attempt comes back once
export const markSuggestFailed = async (userId: string, runId: string | null) => {
  const rows = await db
    .update(businessProfiles)
    .set({ icpSuggestStatus: "failed", icpSuggestCount: sql`greatest(${businessProfiles.icpSuggestCount} - 1, 0)` })
    .where(sameRunningRun(userId, runId))
    .returning({ id: businessProfiles.id });
  return rows.length > 0;
};

const markSuggestIdle = async (userId: string, runId: string | null) => {
  const rows = await db
    .update(businessProfiles)
    .set({ icpSuggestStatus: "idle" })
    .where(sameRunningRun(userId, runId))
    .returning({ id: businessProfiles.id });
  return rows.length > 0;
};

export const checkRun = async (runId: string): Promise<RunCheck> => {
  try {
    const run = await runs.retrieve(runId);
    return { kind: "found", status: run.status, isCompleted: run.isCompleted, isSuccess: run.isSuccess };
  } catch (error) {
    return error instanceof ApiError && error.status === 404 ? { kind: "missing" } : { kind: "unreachable" };
  }
};

export interface SettleDeps {
  checkRun: (runId: string) => Promise<RunCheck>;
  markFailed: (userId: string, runId: string | null) => Promise<boolean>;
  markIdle: (userId: string, runId: string | null) => Promise<boolean>;
}

const defaultDeps: SettleDeps = { checkRun, markFailed: markSuggestFailed, markIdle: markSuggestIdle };

// writes only what the run's fate proves; any doubt (a fresh run, an api error) leaves the row running
export const settleSuggestRun = async (
  userId: string,
  row: SuggestRow,
  now: Date,
  deps: SettleDeps = defaultDeps,
): Promise<SuggestRow["status"]> => {
  const phase = suggestPhase(row, now);
  if (phase === "settled" || phase === "fresh") return resolveSuggestStatus(row, now);

  const run = phase === "check" && row.runId ? await deps.checkRun(row.runId) : undefined;
  const status = resolveSuggestStatus(row, now, run);
  if (status === "failed") await deps.markFailed(userId, row.runId);
  if (status === "idle") await deps.markIdle(userId, row.runId);
  return status;
};
