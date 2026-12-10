import "server-only";

import { ApiError, runs } from "@trigger.dev/sdk";

// what runs.retrieve told us; "unreachable" is any error other than a 404
export type RunCheck =
  | { kind: "found"; status: string; isCompleted: boolean; isSuccess: boolean }
  | { kind: "missing" }
  | { kind: "unreachable" };

export const checkRun = async (runId: string): Promise<RunCheck> => {
  try {
    const run = await runs.retrieve(runId);
    return { kind: "found", status: run.status, isCompleted: run.isCompleted, isSuccess: run.isSuccess };
  } catch (error) {
    return error instanceof ApiError && error.status === 404 ? { kind: "missing" } : { kind: "unreachable" };
  }
};
