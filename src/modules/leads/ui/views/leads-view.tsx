"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { FilterXIcon, PlusIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useDeferredValue, useEffect, useState } from "react";
import { toast } from "sonner";

import { DataPagination } from "@/components/shared/data-pagination";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { SelectionBar } from "@/components/shared/selection-bar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConfirm } from "@/hooks/use-confirm";
import { clampPage } from "@/lib/pagination";
import { NEW_SEARCH_HREF } from "@/modules/dashboard/constants";
import { useTRPC } from "@/trpc/client";

import { BULK_MAX, LEAD_STATUS_LABEL_KEYS, LEAD_STATUSES, leadPath, LEADS_PAGE_SIZE } from "../../constants";
import { useChangeLeadsStatus, useRemoveLead, useRemoveLeads } from "../../hooks/use-lead-mutations";
import { useLeadsFilters } from "../../hooks/use-leads-filters";
import { filtersOf } from "../../lib/filter-state";
import { serializeLeadsFilters } from "../../params";
import type { LeadListItem } from "../../types";
import { useLeadColumns } from "../columns";
import { ExportDialog } from "../export-dialog";
import { LeadCards } from "../lead-cards";
import { SourcesAttribution } from "../sources-attribution";

const LeadsView = () => {
  const t = useTranslations("leads");
  const tRoot = useTranslations();
  const trpc = useTRPC();
  const router = useRouter();
  const [urlFilters, setFilters] = useLeadsFilters();
  // a new filter keeps the current rows on screen until its page arrives, instead of a loading flash
  const { page, ...filters } = useDeferredValue(urlFilters);
  const { data } = useSuspenseQuery(trpc.leads.getMany.queryOptions({ ...filters, page }));
  const [selected, setSelected] = useState<string[]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  // bulk actions take at most BULK_MAX ids: a tick past it is refused here, not by the server later
  const changeSelection = (next: string[]) => {
    if (next.length > BULK_MAX && next.length > selected.length) {
      toast(t("toasts.selectionLimit", { max: BULK_MAX }));
      return;
    }
    setSelected(next);
  };

  const query = serializeLeadsFilters(filtersOf(filters));
  const hrefFor = useCallback((lead: LeadListItem) => leadPath(lead.id, query), [query]);

  const removeLead = useRemoveLead();
  const removeLeads = useRemoveLeads();
  const changeStatus = useChangeLeadsStatus();

  const [ConfirmDialog, confirm] = useConfirm({
    title: "",
    confirmLabel: t("confirm.remove"),
    cancelLabel: t("confirm.keep"),
    variant: "destructive",
  });

  const onRemove = useCallback(
    async (lead: LeadListItem) => {
      const ok = await confirm({ title: t("confirm.removeTitle", { name: lead.companyName }), description: t("confirm.removeDescription") });
      if (ok) removeLead.mutate({ id: lead.id });
    },
    [confirm, removeLead, t],
  );
  const columns = useLeadColumns({ hrefFor, onRemove });

  // a page past the end (rows deleted, filter narrowed) goes back to the last one that exists
  useEffect(() => {
    const clamped = clampPage(page, data.totalPages);
    if (clamped !== page) void setFilters({ page: clamped === 1 ? null : clamped });
  }, [page, data.totalPages, setFilters]);

  if (data.allCount === 0) {
    return (
      <EmptyState
        icon={UsersIcon}
        title={t("list.emptyTitle")}
        description={t("list.emptyDescription")}
        action={
          <Button nativeButton={false} render={<Link href={NEW_SEARCH_HREF} />}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            {t("list.emptyAction")}
          </Button>
        }
      />
    );
  }

  if (data.total === 0) {
    return (
      <EmptyState
        icon={FilterXIcon}
        title={t("list.noResultsTitle")}
        description={t("list.noResultsDescription")}
        action={
          <Button
            variant="outline"
            onClick={() =>
              void setFilters({ search: null, minScore: null, signals: null, statuses: null, icpId: null, source: null, searchId: null, page: null })
            }
          >
            {t("list.resetFilters")}
          </Button>
        }
      />
    );
  }

  const removeSelected = async () => {
    const ok = await confirm({
      title: t("confirm.removeManyTitle", { count: selected.length }),
      description: t("confirm.removeManyDescription"),
    });
    if (ok) removeLeads.mutate({ ids: selected }, { onSuccess: () => setSelected([]) });
  };

  return (
    <div className="grid gap-4">
      <p className="text-[13px] text-muted-foreground md:hidden">
        {t("list.mobileSummary", { total: data.total, sort: t(`sort.${filters.sort}`) })}
      </p>
      <div className="max-md:hidden">
        <DataTable
          columns={columns}
          data={data.items}
          getRowId={(lead) => lead.id}
          onRowClick={(lead) => router.push(hrefFor(lead))}
          enableRowSelection
          selectedIds={selected}
          onSelectionChange={changeSelection}
          className="[&_td]:h-[52px] [&_td]:py-2"
        />
      </div>
      <LeadCards leads={data.items} hrefFor={hrefFor} />
      <DataPagination
        page={page}
        totalPages={data.totalPages}
        total={data.total}
        pageSize={LEADS_PAGE_SIZE}
        noun={t("list.noun")}
        onPageChange={(next) => void setFilters({ page: next === 1 ? null : next })}
      />
      <SourcesAttribution sources={data.items.map((lead) => lead.source)} />

      <SelectionBar
        count={selected.length}
        onClear={() => setSelected([])}
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="sm" disabled={changeStatus.isPending} />}>
                {t("selection.changeStatus")}
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" className="w-44">
                {LEAD_STATUSES.map((status) => (
                  <DropdownMenuItem key={status} onClick={() => changeStatus.mutate({ ids: selected, status })}>
                    {tRoot(LEAD_STATUS_LABEL_KEYS[status])}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="sm" onClick={() => setExportOpen(true)}>
              {t("selection.export")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void removeSelected()} disabled={removeLeads.isPending}>
              {t("selection.remove")}
            </Button>
          </>
        }
      />
      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} target={{ mode: "selection", ids: selected }} />
      <ConfirmDialog />
    </div>
  );
};

export default LeadsView;

export const LeadsViewLoading = () => <LoadingState rows={10} columns={6} />;

export const LeadsViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("leads.list");
  return <ErrorState title={t("errorTitle")} description={t("errorDescription")} onRetry={onRetry} />;
};

export const LeadsSection = () => (
  <QueryBoundary loading={<LeadsViewLoading />} error={(retry) => <LeadsViewError onRetry={retry} />}>
    <LeadsView />
  </QueryBoundary>
);
