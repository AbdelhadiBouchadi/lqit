"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { toast } from "sonner";

import { useErrorMessage } from "@/hooks/use-error-message";
import { STATUSES_BEFORE_CONTACT, type LeadStatus } from "@/modules/leads/constants";
import { useChangeLeadStatus } from "@/modules/leads/hooks/use-lead-mutations";
import { useTRPC } from "@/trpc/client";

// a new run changes the sheet's rows and the daily count shown under «Rédiger»
export const useStartDraft = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  return useMutation(
    trpc.outreach.draft.mutationOptions({
      onSettled: () => queryClient.invalidateQueries(trpc.outreach.getByLead.queryFilter()),
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );
};

// one scope per draft: two quick saves run in order, so the later one is the one that stays
export const useUpdateDraft = (id: string) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  return useMutation(
    trpc.outreach.update.mutationOptions({
      scope: { id: `outreach-draft-${id}` },
      onSuccess: () => queryClient.invalidateQueries(trpc.outreach.getByLead.queryFilter()),
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );
};

// copying is the moment the user reaches out: an untouched lead moves to «Contacté», with a way back
export const useCopyDraft = ({ leadId, status }: { leadId: string; status: LeadStatus }) => {
  const t = useTranslations();
  const { change } = useChangeLeadStatus();

  return useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        toast.error(t("outreach.toasts.copyFailed"));
        return;
      }
      if (!STATUSES_BEFORE_CONTACT.includes(status)) {
        toast(t("outreach.toasts.copied"));
        return;
      }
      const saved = await change(leadId, "contacted", { silent: true });
      if (!saved) {
        toast(t("outreach.toasts.copied"));
        return;
      }
      toast(t("outreach.toasts.copiedContacted"), {
        action: {
          label: t("common.actions.undo"),
          onClick: () => void change(leadId, saved.previousStatus, { silent: true }),
        },
      });
    },
    [change, leadId, status, t],
  );
};
