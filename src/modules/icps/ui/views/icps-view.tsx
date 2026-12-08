"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { PlusIcon, SparklesIcon, TargetIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useTRPC } from "@/trpc/client";

import { icpPath, NEW_ICP_PATH } from "../../constants";
import { useStartSuggest } from "../../hooks/use-start-suggest";
import { useSuggestions } from "../../hooks/use-suggestions";
import { useIcpColumns } from "../columns";
import { SuggestionsSection } from "../suggestions-section";

const IcpsView = () => {
  const t = useTranslations("icps.list");
  const trpc = useTRPC();
  const router = useRouter();
  const { data } = useSuspenseQuery(trpc.icps.getMany.queryOptions());
  const { data: suggestions } = useSuggestions();
  const { start, isPending } = useStartSuggest();
  const columns = useIcpColumns();
  const isRunning = isPending || suggestions.status === "running";

  return (
    <>
      {data.items.length === 0 ? (
        <EmptyState
          icon={TargetIcon}
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={start} disabled={isRunning}>
                {isRunning ? <Spinner aria-hidden /> : <SparklesIcon data-icon="inline-start" aria-hidden />}
                {t("suggest")}
              </Button>
              <Button variant="outline" nativeButton={false} render={<Link href={NEW_ICP_PATH} />}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                {t("createByHand")}
              </Button>
            </div>
          }
        />
      ) : (
        <DataTable
          columns={columns}
          data={data.items}
          getRowId={(icp) => icp.id}
          onRowClick={(icp) => router.push(icpPath(icp.id))}
          className="[&_td]:h-[46px] [&_td]:py-2"
        />
      )}
      <SuggestionsSection className="mt-4" />
    </>
  );
};

export default IcpsView;

export const IcpsViewLoading = () => <LoadingState rows={3} columns={4} />;

export const IcpsViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("icps.list");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const IcpsSection = () => (
  <QueryBoundary loading={<IcpsViewLoading />} error={(retry) => <IcpsViewError onRetry={retry} />}>
    <IcpsView />
  </QueryBoundary>
);
