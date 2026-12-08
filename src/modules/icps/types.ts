import type { inferRouterOutputs } from "@trpc/server";

import type { AppRouter } from "@/trpc/routers/_app";

type IcpsOutputs = inferRouterOutputs<AppRouter>["icps"];

export type IcpGetOne = NonNullable<IcpsOutputs["getOne"]>;
export type IcpGetMany = IcpsOutputs["getMany"]["items"];
export type IcpSuggestions = IcpsOutputs["getSuggestions"];
export type IcpSuggestionItem = IcpSuggestions["items"][number];
export type IcpOptions = IcpsOutputs["getOptions"];

export enum IcpStatus {
  Suggested = "suggested",
  Active = "active",
}

export enum IcpOrigin {
  Manual = "manual",
  Ai = "ai",
}

export enum IcpTargetSize {
  Any = "any",
  Independent = "independent",
  SmallChain = "small_chain",
  Large = "large",
}

export enum IcpSuggestStatus {
  Idle = "idle",
  Running = "running",
  Failed = "failed",
}
