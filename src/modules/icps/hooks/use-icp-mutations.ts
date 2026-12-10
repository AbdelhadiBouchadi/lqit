"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

// a profile write touches the list, the detail, the selects of later screens and the sidebar count
const useInvalidateIcps = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.icps.getMany.queryFilter()),
      queryClient.invalidateQueries(trpc.icps.getOne.queryFilter()),
      queryClient.invalidateQueries(trpc.icps.getOptions.queryFilter()),
      queryClient.invalidateQueries(trpc.icps.getSuggestions.queryFilter()),
      queryClient.invalidateQueries(trpc.dashboard.getSummary.queryFilter()),
      queryClient.invalidateQueries(trpc.leadSearches.getLaunchContext.queryFilter()),
    ]);
};

export const useCreateIcp = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateIcps();
  return useMutation(trpc.icps.create.mutationOptions({ onSuccess: invalidate }));
};

export const useUpdateIcp = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateIcps();
  return useMutation(trpc.icps.update.mutationOptions({ onSuccess: invalidate }));
};

export const useRemoveIcp = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateIcps();
  return useMutation(trpc.icps.remove.mutationOptions({ onSuccess: invalidate }));
};

export const useAcceptSuggestion = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateIcps();
  return useMutation(trpc.icps.acceptSuggestion.mutationOptions({ onSuccess: invalidate }));
};

export const useDismissSuggestion = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.icps.dismissSuggestion.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(trpc.icps.getSuggestions.queryFilter()),
    }),
  );
};

// settled, not success: a refused start (already running) still has a fresh status to show
export const useSuggestIcps = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useMutation(
    trpc.icps.suggest.mutationOptions({
      onSettled: () => queryClient.invalidateQueries(trpc.icps.getSuggestions.queryFilter()),
    }),
  );
};
