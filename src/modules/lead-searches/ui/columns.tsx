"use client";

import { ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { createDataTableColumns } from "@/components/shared/data-table";
import { RelativeTime } from "@/components/shared/relative-time";
import { RunStatusBadge } from "@/components/shared/run-status-badge";

import { ACTIVE_STATUSES } from "../constants";
import type { LeadSearchListItem } from "../types";

const helper = createDataTableColumns<LeadSearchListItem>();

export const useSearchColumns = () => {
  const t = useTranslations("searches.list");

  return useMemo(
    () =>
      helper.columns([
        helper.accessor("icpSnapshot", {
          header: () => t("columns.icp"),
          cell: ({ getValue }) => <span className="line-clamp-2 min-w-40 font-semibold">{getValue().name}</span>,
        }),
        helper.accessor("status", {
          header: () => t("columns.status"),
          cell: ({ getValue }) => <RunStatusBadge status={getValue()} />,
        }),
        helper.accessor("createdAt", {
          header: () => t("columns.launched"),
          cell: ({ getValue }) => <RelativeTime date={getValue()} variant="calendar" className="whitespace-nowrap" />,
        }),
        helper.display({
          id: "leads",
          header: () => t("columns.leads"),
          cell: ({ row }) =>
            ACTIVE_STATUSES.includes(row.original.status) ? (
              <span className="text-muted-foreground">-</span>
            ) : (
              <span className="tabular-nums">{row.original.leadsFound}</span>
            ),
        }),
        helper.display({
          id: "ai",
          header: () => t("columns.ai"),
          cell: ({ row }) => (
            <span className="tabular-nums">{t("aiValue", { used: row.original.aiRequests, budget: row.original.aiRequestBudget })}</span>
          ),
        }),
        helper.display({
          id: "open",
          header: () => <span className="sr-only">{t("openColumn")}</span>,
          cell: () => <ChevronRightIcon aria-hidden className="ml-auto size-4 text-muted-foreground" />,
        }),
      ]),
    [t],
  );
};
