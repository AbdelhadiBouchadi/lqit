"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { PlusIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { DataPagination } from "@/components/shared/data-pagination";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";

import { ACTIVE_STATUSES, LIST_ACTIVE_POLL_MS, NEW_SEARCH_PATH, searchPath, SEARCHES_PAGE_SIZE } from "../../constants";
import { useSearchesFilters } from "../../hooks/use-searches-filters";
import { useSearchColumns } from "../columns";

const SearchesView = () => {
  const t = useTranslations("searches.list");
  const trpc = useTRPC();
  const router = useRouter();
  const [{ page }, setFilters] = useSearchesFilters();
  const { data } = useSuspenseQuery({
    ...trpc.leadSearches.getMany.queryOptions({ page }),
    // only an active row changes on its own; a settled list stays still
    refetchInterval: (query) =>
      query.state.data?.items.some((item) => ACTIVE_STATUSES.includes(item.status)) ? LIST_ACTIVE_POLL_MS : false,
  });
  const columns = useSearchColumns();

  if (data.total === 0) {
    return (
      <EmptyState
        icon={SearchIcon}
        title={t("emptyTitle")}
        description={t("emptyDescription")}
        action={
          <Button nativeButton={false} render={<Link href={NEW_SEARCH_PATH} />}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            {t("new")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-3">
      <DataTable
        columns={columns}
        data={data.items}
        getRowId={(search) => search.id}
        onRowClick={(search) => router.push(searchPath(search.id))}
        className="[&_td]:h-[46px] [&_td]:py-2"
      />
      {data.totalPages > 1 ? (
        <DataPagination
          page={page}
          totalPages={data.totalPages}
          total={data.total}
          pageSize={SEARCHES_PAGE_SIZE}
          noun={t("noun")}
          onPageChange={(next) => void setFilters({ page: next })}
        />
      ) : null}
    </div>
  );
};

export default SearchesView;

export const SearchesViewLoading = () => <LoadingState rows={4} columns={5} />;

export const SearchesViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("searches.list");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const SearchesSection = () => (
  <QueryBoundary loading={<SearchesViewLoading />} error={(retry) => <SearchesViewError onRetry={retry} />}>
    <SearchesView />
  </QueryBoundary>
);
