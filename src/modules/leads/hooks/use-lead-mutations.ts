"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { toast } from "sonner";

import { useErrorMessage } from "@/hooks/use-error-message";
import { useTRPC } from "@/trpc/client";

import { LEAD_STATUS_LABEL_KEYS, type LeadStatus } from "../constants";
import type { LeadFilters } from "../schemas";

// a lead write moves the table, the lead page, its neighbours, the sidebar count and the counts shown by profiles and runs
export const useInvalidateLeads = () => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries(trpc.leads.getMany.queryFilter()),
        queryClient.invalidateQueries(trpc.leads.getOne.queryFilter()),
        queryClient.invalidateQueries(trpc.leads.getNeighbors.queryFilter()),
        queryClient.invalidateQueries(trpc.outreach.getByLead.queryFilter()),
        queryClient.invalidateQueries(trpc.dashboard.getSummary.queryFilter()),
        queryClient.invalidateQueries(trpc.icps.getMany.queryFilter()),
        queryClient.invalidateQueries(trpc.icps.getOne.queryFilter()),
        queryClient.invalidateQueries(trpc.leadSearches.getFoundLeads.queryFilter()),
      ]),
    [trpc, queryClient],
  );
};

// no optimistic update: the toast names the status the server saved, and «Annuler» puts the previous one back.
// Refetched on error too, so a select that showed the refused status goes back to the saved one
export const useChangeLeadStatus = () => {
  const t = useTranslations();
  const trpc = useTRPC();
  const invalidate = useInvalidateLeads();
  const errorMessage = useErrorMessage();
  const mutation = useMutation(trpc.leads.updateStatus.mutationOptions({ onSettled: invalidate }));
  const { mutateAsync } = mutation;

  const change = useCallback(
    async (id: string, status: LeadStatus, { silent = false }: { silent?: boolean } = {}) => {
      try {
        const saved = await mutateAsync({ id, status });
        if (silent || saved.previousStatus === saved.status) return saved;
        toast(t("leads.toasts.statusChanged", { status: t(LEAD_STATUS_LABEL_KEYS[saved.status]) }), {
          description: saved.companyName,
          action: {
            label: t("common.actions.undo"),
            onClick: () => {
              void mutateAsync({ id, status: saved.previousStatus }).then(
                (restored) => toast(t("leads.toasts.statusRestored", { status: t(LEAD_STATUS_LABEL_KEYS[restored.status]) })),
                (error: unknown) => toast.error(errorMessage(error)),
              );
            },
          },
        });
        return saved;
      } catch (error) {
        toast.error(errorMessage(error));
        return null;
      }
    },
    [mutateAsync, t, errorMessage],
  );

  return { change, isPending: mutation.isPending };
};

export const useChangeLeadsStatus = () => {
  const t = useTranslations();
  const trpc = useTRPC();
  const invalidate = useInvalidateLeads();
  const errorMessage = useErrorMessage();
  return useMutation(
    trpc.leads.updateStatusMany.mutationOptions({
      onSuccess: (result) => {
        toast(t("leads.toasts.statusChangedMany", { count: result.count, status: t(LEAD_STATUS_LABEL_KEYS[result.status]) }));
      },
      onSettled: invalidate,
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );
};

export const useRemoveLead = () => {
  const t = useTranslations("leads.toasts");
  const trpc = useTRPC();
  const invalidate = useInvalidateLeads();
  const errorMessage = useErrorMessage();
  return useMutation(
    trpc.leads.remove.mutationOptions({
      onSuccess: async (row) => {
        await invalidate();
        toast(t("removed", { name: row.companyName }));
      },
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );
};

export const useRemoveLeads = () => {
  const t = useTranslations("leads.toasts");
  const trpc = useTRPC();
  const invalidate = useInvalidateLeads();
  const errorMessage = useErrorMessage();
  return useMutation(
    trpc.leads.removeMany.mutationOptions({
      onSuccess: async (result) => {
        await invalidate();
        toast(t("removedMany", { count: result.count }));
      },
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );
};

const download = (filename: string, csv: string) => {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // the click has started the download; the url is only needed until then
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

export type ExportTarget = { mode: "selection"; ids: string[] } | ({ mode: "filters" } & LeadFilters);

// the file is built by the procedure and saved from memory: no route handler, nothing cached
export const useExportLeads = () => {
  const t = useTranslations("leads.toasts");
  const trpc = useTRPC();
  return useMutation(
    trpc.leads.export.mutationOptions({
      onSuccess: (file) => {
        download(file.filename, file.csv);
        toast(t("exported", { count: file.count }));
      },
      onError: () => toast.error(t("exportFailedTitle"), { description: t("exportFailedDescription") }),
    }),
  );
};
