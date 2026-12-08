"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@/trpc/client";

// every profile write changes the profile and the company name in the sidebar
const useInvalidateProfile = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.businessProfile.get.queryFilter()),
      queryClient.invalidateQueries(trpc.businessProfile.getLiveToken.queryFilter()),
      queryClient.invalidateQueries(trpc.dashboard.getSummary.queryFilter()),
    ]);
};

export const useUpdateProfile = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateProfile();
  return useMutation(trpc.businessProfile.update.mutationOptions({ onSuccess: invalidate }));
};

export const useDraftFromUrl = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateProfile();
  return useMutation(trpc.businessProfile.draftFromUrl.mutationOptions({ onSettled: invalidate }));
};

export const useStartManual = () => {
  const trpc = useTRPC();
  const invalidate = useInvalidateProfile();
  return useMutation(trpc.businessProfile.startManual.mutationOptions({ onSuccess: invalidate }));
};

export { useInvalidateProfile };
