"use client";

import { useSuspenseQuery } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

import { SUGGEST_POLL_MS } from "../constants";

// polls only while a run is going: realtime connections are kept for the two progress screens
export const useSuggestions = () => {
  const trpc = useTRPC();
  return useSuspenseQuery(
    trpc.icps.getSuggestions.queryOptions(undefined, {
      refetchInterval: (query) => (query.state.data?.status === "running" ? SUGGEST_POLL_MS : false),
    }),
  );
};
