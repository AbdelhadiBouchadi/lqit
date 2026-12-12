"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

// a batch that starts or ends moves the budget everywhere it shows: sidebar, new search, lead page
const useInvalidateDeep = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.deepSearch.getBatch.queryFilter()),
      queryClient.invalidateQueries(trpc.deepSearch.getLatestBatch.queryFilter()),
      queryClient.invalidateQueries(trpc.deepSearch.getBudget.queryFilter()),
      queryClient.invalidateQueries(trpc.leads.getOne.queryFilter()),
      queryClient.invalidateQueries(trpc.dashboard.getSummary.queryFilter()),
    ]);
};

export const useStartDeepSearch = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateDeep();
  return useMutation(trpc.deepSearch.start.mutationOptions({ onSuccess: () => invalidate() }));
};

export const useStartBestDeepSearch = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateDeep();
  return useMutation(trpc.deepSearch.startBest.mutationOptions({ onSuccess: () => invalidate() }));
};

export const useStopDeepSearch = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const invalidate = useInvalidateDeep();
  return useMutation(
    trpc.deepSearch.stop.mutationOptions({
      onSuccess: () =>
        Promise.all([
          invalidate(),
          queryClient.invalidateQueries(trpc.deepSearch.getLiveToken.queryFilter()),
          queryClient.invalidateQueries(trpc.leads.getMany.queryFilter()),
        ]),
    }),
  );
};

// take-over, hand-back and skip only change the analysis row and its journal
const useControlOptions = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return {
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries(trpc.deepSearch.getBatch.queryFilter()),
        queryClient.invalidateQueries(trpc.deepSearch.getLatestBatch.queryFilter()),
      ]),
  };
};

export const useTakeOver = () => {
  const trpc = useTRPC();
  return useMutation(trpc.deepSearch.takeOver.mutationOptions(useControlOptions()));
};

export const useHandBack = () => {
  const trpc = useTRPC();
  return useMutation(trpc.deepSearch.handBack.mutationOptions(useControlOptions()));
};

export const useSkipStep = () => {
  const trpc = useTRPC();
  return useMutation(trpc.deepSearch.skip.mutationOptions(useControlOptions()));
};

// the run ended: the rows, the leads it touched and every counter are fresh again
export const useInvalidateFinishedDeep = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const invalidate = useInvalidateDeep();
  return () =>
    Promise.all([
      invalidate(),
      queryClient.invalidateQueries(trpc.leads.getMany.queryFilter()),
      queryClient.invalidateQueries(trpc.leadSearches.getOne.queryFilter()),
    ]);
};
