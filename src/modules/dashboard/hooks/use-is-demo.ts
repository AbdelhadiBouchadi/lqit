"use client";

import { useQuery } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

// the server decides from the session e-mail; this only greys out what the procedures would refuse anyway
export const useIsDemo = () => {
  const trpc = useTRPC();
  const { data } = useQuery(trpc.dashboard.getSummary.queryOptions());
  return data?.isDemo ?? false;
};
