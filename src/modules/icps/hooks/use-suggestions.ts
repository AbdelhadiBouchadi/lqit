"use client";

import { useSuspenseQuery } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

import { suggestPollInterval } from "../lib/suggest-status";

// polls until the server says idle or failed: realtime connections are kept for the two progress screens
export const useSuggestions = () => {
  const trpc = useTRPC();
  return useSuspenseQuery(
    trpc.icps.getSuggestions.queryOptions(undefined, {
      refetchInterval: (query) => suggestPollInterval(query.state.data, new Date()),
    }),
  );
};
