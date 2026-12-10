import type { inferRouterOutputs } from "@trpc/server";

import type { AppRouter } from "@/trpc/routers/_app";

type LeadSearchesOutputs = inferRouterOutputs<AppRouter>["leadSearches"];

export type LeadSearchGetMany = LeadSearchesOutputs["getMany"];
export type LeadSearchListItem = LeadSearchGetMany["items"][number];
export type LeadSearchGetOne = LeadSearchesOutputs["getOne"];
export type FoundLeadRow = LeadSearchesOutputs["getFoundLeads"][number];
export type LaunchContext = LeadSearchesOutputs["getLaunchContext"];
export type LaunchIcp = LaunchContext["icps"][number];

export enum LeadSearchStatusEnum {
  Queued = "queued",
  Running = "running",
  Completed = "completed",
  Failed = "failed",
  Canceled = "canceled",
}
