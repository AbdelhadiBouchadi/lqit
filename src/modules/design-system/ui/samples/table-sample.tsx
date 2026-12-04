"use client";

import { DownloadIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { createDataTableColumns, DataTable } from "@/components/shared/data-table";
import { DataPagination } from "@/components/shared/data-pagination";
import { FoundMarker } from "@/components/shared/found-marker";
import { ScoreBadge } from "@/components/shared/score-badge";
import { SelectionBar } from "@/components/shared/selection-bar";
import { Button } from "@/components/ui/button";

import { SAMPLE_LEADS, SAMPLE_PAGE_SIZE, type SampleLead } from "../../constants";
import { LeadStatusBadge } from "./status-badges";

const helper = createDataTableColumns<SampleLead>();

/** Columns at module scope, selection kept by id across pages. Real lists keep the page in the URL, not in state. */
export const TableSample = () => {
  const t = useTranslations("system.table");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>(["l2"]);

  const totalPages = Math.ceil(SAMPLE_LEADS.length / SAMPLE_PAGE_SIZE);
  const rows = SAMPLE_LEADS.slice((page - 1) * SAMPLE_PAGE_SIZE, page * SAMPLE_PAGE_SIZE);

  const columns = helper.columns([
    helper.accessor("name", {
      header: () => t("company"),
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-2">
          {row.original.status === "new" ? <FoundMarker /> : null}
          <div className="grid min-w-0">
            <span className="truncate font-medium">{row.original.name}</span>
            <span className="truncate font-mono text-xs text-muted-foreground">{row.original.domain}</span>
          </div>
        </div>
      ),
    }),
    helper.accessor("district", {
      header: () => t("district"),
      cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span>,
    }),
    helper.accessor("score", {
      header: () => t("score"),
      cell: ({ getValue }) => <ScoreBadge score={getValue()} />,
    }),
    helper.accessor("status", {
      header: () => t("status"),
      cell: ({ getValue }) => <LeadStatusBadge status={getValue()} />,
    }),
  ]);

  return (
    <div className="grid gap-3">
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(lead) => lead.id}
        enableRowSelection
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
      />
      <DataPagination
        page={page}
        totalPages={totalPages}
        onPageChange={setPage}
        total={SAMPLE_LEADS.length}
        pageSize={SAMPLE_PAGE_SIZE}
        noun={t("noun")}
      />
      <SelectionBar
        count={selectedIds.length}
        onClear={() => setSelectedIds([])}
        floating={false}
        actions={
          <>
            <Button size="sm" variant="outline">
              {t("changeStatus")}
            </Button>
            <Button size="sm" variant="outline">
              <DownloadIcon data-icon="inline-start" aria-hidden />
              {t("export")}
            </Button>
            <Button size="sm" variant="outline">
              <Trash2Icon data-icon="inline-start" aria-hidden />
              {t("delete")}
            </Button>
          </>
        }
      />
    </div>
  );
};
