import type { inferRouterOutputs } from "@trpc/server";

import type { AppRouter } from "@/trpc/routers/_app";

type DeepOutputs = inferRouterOutputs<AppRouter>["deepSearch"];

export type DeepBudget = DeepOutputs["getBudget"];
export type DeepBatch = NonNullable<DeepOutputs["getBatch"]>;
export type DeepAnalysis = DeepBatch["analyses"][number];
export type DeepStartResult = DeepOutputs["start"];

/** Mirrors the deep_status pgEnum, kept in lockstep. */
export enum DeepStatus {
  Queued = "queued",
  Running = "running",
  WaitingUser = "waiting_user",
  Done = "done",
  Expired = "expired",
  Failed = "failed",
  Canceled = "canceled",
}
