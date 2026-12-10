"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

// the list, the launch counts, the sidebar quota and the ICP list's «Dernière» all move with a new search
export const useCreateLeadSearch = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.leadSearches.create.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(trpc.leadSearches.getMany.queryFilter()),
          queryClient.invalidateQueries(trpc.leadSearches.getLaunchContext.queryFilter()),
          queryClient.invalidateQueries(trpc.dashboard.getSummary.queryFilter()),
          queryClient.invalidateQueries(trpc.icps.getMany.queryFilter()),
        ]);
      },
    }),
  );
};

export const useCancelLeadSearch = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.leadSearches.cancel.mutationOptions({
      onSuccess: async (_, { id }) => {
        await Promise.all([
          queryClient.invalidateQueries(trpc.leadSearches.getOne.queryFilter({ id })),
          queryClient.invalidateQueries(trpc.leadSearches.getFoundLeads.queryFilter({ id })),
          queryClient.invalidateQueries(trpc.leadSearches.getLiveToken.queryFilter({ id })),
          queryClient.invalidateQueries(trpc.leadSearches.getMany.queryFilter()),
          queryClient.invalidateQueries(trpc.dashboard.getSummary.queryFilter()),
        ]);
      },
    }),
  );
};

// a finished run wrote leads, counters and maybe gave its attempt back
export const useInvalidateFinishedSearch = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return (id: string) =>
    Promise.all([
      queryClient.invalidateQueries(trpc.leadSearches.getOne.queryFilter({ id })),
      queryClient.invalidateQueries(trpc.leadSearches.getFoundLeads.queryFilter({ id })),
      queryClient.invalidateQueries(trpc.leadSearches.getMany.queryFilter()),
      queryClient.invalidateQueries(trpc.dashboard.getSummary.queryFilter()),
      queryClient.invalidateQueries(trpc.icps.getMany.queryFilter()),
    ]);
};
