"use client";

import { MoreHorizontalIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { createDataTableColumns } from "@/components/shared/data-table";
import { FoundMarker } from "@/components/shared/found-marker";
import { AnalysedIcon } from "./analysed-icon";
import { RelativeTime } from "@/components/shared/relative-time";
import { ScoreSplit } from "@/components/shared/score-split";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { usePlaceText } from "../hooks/use-lead-labels";
import type { LeadListItem } from "../types";
import { SignalCell } from "./signal-cell";
import { StatusSelect } from "./status-select";

const helper = createDataTableColumns<LeadListItem>();

interface Options {
  hrefFor: (lead: LeadListItem) => Route;
  onRemove: (lead: LeadListItem) => void;
}

export const useLeadColumns = ({ hrefFor, onRemove }: Options) => {
  const t = useTranslations("leads");
  const placeText = usePlaceText();

  return useMemo(
    () =>
      helper.columns([
        helper.accessor("companyName", {
          header: () => t("columns.company"),
          cell: ({ row }) => {
            const lead = row.original;
            return (
              <span className="grid min-w-44 gap-0.5">
                <span className="flex items-center gap-1.5">
                  <span className="line-clamp-1 font-semibold">{lead.companyName}</span>
                  {lead.status === "new" ? <FoundMarker /> : null}
                  {lead.analysedAt ? <AnalysedIcon /> : null}
                </span>
                {lead.domain ? (
                  <span className="truncate text-[13px] text-muted-foreground">{lead.domain}</span>
                ) : (
                  <span className="text-[13px] text-muted-foreground italic">{t("list.noSite")}</span>
                )}
              </span>
            );
          },
        }),
        helper.display({
          id: "place",
          header: () => t("columns.place"),
          cell: ({ row }) => <span className="line-clamp-2 min-w-24">{placeText(row.original) ?? ""}</span>,
        }),
        helper.accessor("signals", {
          header: () => t("columns.signals"),
          cell: ({ getValue }) => <SignalCell signals={getValue()} />,
        }),
        helper.accessor("score", {
          header: () => (
            <span className="whitespace-nowrap">
              {t("columns.score")} <span className="font-normal text-muted-foreground">{t("columns.scoreSplit")}</span>
            </span>
          ),
          cell: ({ row }) => <ScoreSplit score={row.original.score} fit={row.original.fitScore} need={row.original.needScore} />,
        }),
        helper.accessor("status", {
          header: () => t("columns.status"),
          cell: ({ row }) => (
            <StatusSelect leadId={row.original.id} companyName={row.original.companyName} status={row.original.status} />
          ),
        }),
        helper.accessor("createdAt", {
          header: () => t("columns.found"),
          cell: ({ getValue }) => <RelativeTime date={getValue()} className="whitespace-nowrap" />,
        }),
        helper.display({
          id: "actions",
          header: () => <span className="sr-only">{t("columns.actions")}</span>,
          cell: ({ row }) => (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("list.rowActions", { name: row.original.companyName })}
                onClick={(event) => event.stopPropagation()}
                render={<Button variant="ghost" size="icon-sm" />}
              >
                <MoreHorizontalIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40" onClick={(event) => event.stopPropagation()}>
                <DropdownMenuItem render={<Link href={hrefFor(row.original)} />}>{t("list.open")}</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => onRemove(row.original)}>
                  {t("list.remove")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ),
        }),
      ]),
    [t, placeText, hrefFor, onRemove],
  );
};
