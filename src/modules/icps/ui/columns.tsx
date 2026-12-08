"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { createDataTableColumns } from "@/components/shared/data-table";

import { useIcpLabels } from "../hooks/use-icp-labels";
import type { IcpGetMany } from "../types";
import { IcpChips } from "./icp-chips";

const helper = createDataTableColumns<IcpGetMany[number]>();

// two chips per cell, the rest as «+N»: the row action column must stay on screen at 1296px
const MAX_CHIPS = 2;

export const useIcpColumns = () => {
  const t = useTranslations("icps.list.columns");
  const labels = useIcpLabels();

  return useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          header: () => t("name"),
          cell: ({ getValue }) => <span className="line-clamp-2 min-w-40 font-semibold">{getValue()}</span>,
        }),
        helper.accessor("sectors", {
          header: () => t("sectors"),
          cell: ({ getValue }) => <IcpChips items={getValue().map(labels.sector)} max={MAX_CHIPS} />,
        }),
        helper.display({
          id: "zone",
          header: () => t("zone"),
          cell: ({ row }) => (
            <span className="whitespace-nowrap">{labels.zone(row.original.cities, row.original.radiusKm)}</span>
          ),
        }),
        helper.accessor("signals", {
          header: () => t("signals"),
          cell: ({ getValue }) => <IcpChips items={getValue().map(labels.signalChip)} max={MAX_CHIPS} />,
        }),
      ]),
    [t, labels],
  );
};
