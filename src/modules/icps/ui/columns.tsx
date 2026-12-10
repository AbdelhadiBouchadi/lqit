"use client";

import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useMemo } from "react";

import { createDataTableColumns } from "@/components/shared/data-table";
import { SignalBadge } from "@/components/shared/signal-badge";
import { Button } from "@/components/ui/button";
import { newSearchPath } from "@/modules/lead-searches/constants";

import { useIcpLabels } from "../hooks/use-icp-labels";
import type { IcpGetMany } from "../types";
import { IcpChips } from "./icp-chips";

const helper = createDataTableColumns<IcpGetMany[number]>();

// two chips per cell, the rest as «+N»: the row action column must stay on screen at 1296px
const MAX_CHIPS = 2;

export const useIcpColumns = () => {
  const t = useTranslations("icps.list");
  const tTime = useTranslations("common.time");
  const format = useFormatter();
  // days compared in the app's time zone, the same way on the server and in the browser
  const now = useNow();
  const labels = useIcpLabels();

  return useMemo(() => {
    const dayOf = (value: Date) => format.dateTime(value, { year: "numeric", month: "2-digit", day: "2-digit" });
    return helper.columns([
        helper.accessor("name", {
          header: () => t("columns.name"),
          cell: ({ getValue }) => <span className="line-clamp-2 min-w-40 font-semibold">{getValue()}</span>,
        }),
        helper.accessor("sectors", {
          header: () => t("columns.sectors"),
          cell: ({ getValue }) => <IcpChips items={getValue().map(labels.sector)} max={MAX_CHIPS} />,
        }),
        helper.display({
          id: "zone",
          header: () => t("columns.zone"),
          cell: ({ row }) => <span className="whitespace-nowrap">{labels.zone(row.original.cities, row.original.radiusKm)}</span>,
        }),
        helper.accessor("wantedSignals", {
          header: () => t("columns.signals"),
          cell: ({ getValue }) => {
            const signals = getValue();
            const hidden = signals.length - MAX_CHIPS;
            return (
              <span className="flex flex-wrap items-center gap-1.5">
                {signals.slice(0, MAX_CHIPS).map((signal) => (
                  <SignalBadge key={signal} signal={signal} />
                ))}
                {hidden > 0 ? (
                  <IcpChips items={signals.slice(MAX_CHIPS).map(labels.signal)} max={0} />
                ) : null}
              </span>
            );
          },
        }),
        helper.accessor("leadCount", {
          header: () => t("columns.leads"),
          cell: ({ getValue }) => <span className="tabular-nums">{format.number(getValue())}</span>,
        }),
        helper.accessor("lastSearch", {
          header: () => t("columns.last"),
          cell: ({ getValue }) => {
            const last = getValue();
            if (!last) return <span className="text-muted-foreground">-</span>;
            const date = dayOf(last.createdAt) === dayOf(now)
              ? tTime("today")
              : format.dateTime(last.createdAt, { day: "numeric", month: "short" });
            return <span className="whitespace-nowrap">{last.status === "failed" ? t("lastFailed", { date }) : date}</span>;
          },
        }),
        helper.display({
          id: "launch",
          header: () => <span className="sr-only">{t("columns.launch")}</span>,
          cell: ({ row }) => (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={newSearchPath(row.original.id)} />}
              aria-label={t("launchLabel", { name: row.original.name })}
              onClick={(event) => event.stopPropagation()}
            >
              {t("columns.launch")}
              <ChevronRightIcon data-icon="inline-end" aria-hidden />
            </Button>
          ),
        }),
    ]);
  }, [t, tTime, format, labels, now]);
};
