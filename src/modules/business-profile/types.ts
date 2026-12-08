import type { inferRouterOutputs } from "@trpc/server";

import type { AppRouter } from "@/trpc/routers/_app";

export type BusinessProfileGetOne = NonNullable<inferRouterOutputs<AppRouter>["businessProfile"]["get"]>;
export type DraftStart = inferRouterOutputs<AppRouter>["businessProfile"]["draftFromUrl"];

export enum ProfileDraftStatus {
  Idle = "idle",
  Drafting = "drafting",
  Ready = "ready",
  Failed = "failed",
}
