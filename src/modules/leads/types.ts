import type { inferRouterOutputs } from "@trpc/server";

import type { AppRouter } from "@/trpc/routers/_app";

type LeadsOutputs = inferRouterOutputs<AppRouter>["leads"];

export type LeadGetMany = LeadsOutputs["getMany"]["items"];
export type LeadListItem = LeadGetMany[number];
export type LeadGetOne = NonNullable<LeadsOutputs["getOne"]>;
export type LeadSignal = LeadGetOne["signals"][number];
export type LeadEvidenceItem = LeadGetOne["evidence"][number];
export type LeadEvent = LeadGetOne["events"][number];
export type LeadNeighbors = LeadsOutputs["getNeighbors"];
export type LeadFilterOptions = LeadsOutputs["getFilterOptions"];

export enum LeadStatus {
  New = "new",
  Qualified = "qualified",
  Contacted = "contacted",
  Won = "won",
  Lost = "lost",
  Discarded = "discarded",
}

export enum LeadEventType {
  Found = "found",
  StatusChanged = "status_changed",
  DraftCreated = "draft_created",
  DeepSearchDone = "deep_search_done",
}
