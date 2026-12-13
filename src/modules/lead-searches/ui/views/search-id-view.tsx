"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { AppWindowIcon, BanIcon, ChevronRightIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { DemoDataAttribution } from "@/components/shared/demo-data-attribution";
import { DemoLock } from "@/components/shared/demo-lock";
import { OsmAttribution } from "@/components/shared/osm-attribution";
import { OvertureAttribution } from "@/components/shared/overture-attribution";
import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { RunStatusBadge } from "@/components/shared/run-status-badge";
import { SignalBadge } from "@/components/shared/signal-badge";
import { Stat } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/use-confirm";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useIsDemo } from "@/modules/dashboard/hooks/use-is-demo";
import { analysisPath, DEEP_BATCH_MAX, DEEP_ERROR_KEYS } from "@/modules/deep-search/constants";
import { useStartBestDeepSearch } from "@/modules/deep-search/hooks/use-deep-search-mutations";
import type { NeedSignalKey } from "@/modules/icps/constants";
import { useTRPC } from "@/trpc/client";

import { ACTIVE_STATUSES, LIST_ACTIVE_POLL_MS, newSearchPath, SEARCHES_PATH, searchLeadsPath } from "../../constants";
import { useCancelLeadSearch, useInvalidateFinishedSearch } from "../../hooks/use-lead-search-mutations";
import { currentStep } from "../../lib/progress";
import { takeLiveToken } from "../../lib/live-token";
import type { RunMetadata } from "../../lib/run-metadata";
import type { FoundLead } from "../../schemas";
import type { FoundLeadRow, LeadSearchGetOne } from "../../types";
import { RunProgress } from "../run-progress";
import { FoundCard, UsageCard } from "../run-side-cards";
import { StepTimeline } from "../step-timeline";

type Search = NonNullable<LeadSearchGetOne>;

interface Props {
  searchId: string;
}

const TOP_SIGNALS = 3;
// a finished run shows its best few; the full list is the leads page
const FOUND_WHEN_ENDED = 8;

export const SearchNotFound = () => {
  const t = useTranslations("searches.run");
  return (
    <EmptyState
      icon={SearchXIcon}
      title={t("notFoundTitle")}
      description={t("notFoundDescription")}
      action={
        <Button variant="outline" nativeButton={false} render={<Link href={SEARCHES_PATH} />}>
          {t("backToList")}
        </Button>
      }
    />
  );
};

// stored leads of this search are all new: a known lead is never saved twice
const toFound = (rows: readonly FoundLeadRow[]): FoundLead[] =>
  rows.map((row) => ({
    name: row.companyName,
    neighbourhood: row.neighbourhood,
    locality: row.locality,
    cityKey: row.cityKey,
    score: row.score,
    topSignal: row.topSignal,
    isNew: true,
  }));

const LaunchedLine = ({ search }: { search: Search }) => {
  const t = useTranslations("searches.run");
  const format = useFormatter();
  const now = useNow();
  const day = (date: Date) => format.dateTime(date, { year: "numeric", month: "numeric", day: "numeric" });
  const time = format.dateTime(search.createdAt, { hour: "2-digit", minute: "2-digit" });
  const line =
    day(search.createdAt) === day(now)
      ? t("launchedToday", { time, count: search.targetCount })
      : t("launchedOn", { date: format.dateTime(search.createdAt, { day: "numeric", month: "long" }), time, count: search.targetCount });
  const deep = search.progress.steps.find((step) => step.key === "deep_search");
  if (!deep || deep.status === "skipped" || deep.status === "failed") return line;
  // «…, puis analyse approfondie des 2 meilleurs.»: the search line loses its full stop for the addition.
  // The count is known once the hand-off is done; before, only its upper bound
  const addition =
    deep.status === "done" && typeof deep.params.count === "number"
      ? t("launchedDeep", { count: deep.params.count })
      : t("launchedDeepUpTo", { count: DEEP_BATCH_MAX });
  return `${line.replace(/\.$/, "")}${addition}`;
};

const CompletedSummary = ({ search }: { search: Search }) => {
  const t = useTranslations("searches.run");
  const topSignals = (Object.entries(search.signalCounts) as [NeedSignalKey, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_SIGNALS);
  const minutes =
    search.startedAt && search.endedAt ? Math.round((search.endedAt.getTime() - search.startedAt.getTime()) / 60_000) : null;

  return (
    <section aria-labelledby="resultat" className="grid gap-5 rounded-xl border bg-card px-5 py-5">
      <h2 id="resultat" className="sr-only">
        {t("result")}
      </h2>
      <div className="grid grid-cols-3 gap-4 rounded-lg border px-4 py-4">
        <Stat value={search.leadsFound} label={t("stats.found")} />
        <Stat value={search.leadsNew} label={t("stats.new")} />
        <Stat value={search.leadsKnown} label={t("stats.known")} />
      </div>
      {topSignals.length ? (
        <div className="grid gap-2">
          <h3 className="text-sm text-muted-foreground">{t("topSignals")}</h3>
          <ul className="flex flex-wrap gap-2">
            {topSignals.map(([signal, count]) => (
              <li key={signal}>
                <SignalBadge signal={signal} count={count} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <dl className="grid gap-2 text-sm">
        {minutes !== null ? (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("duration")}</dt>
            <dd className="tabular-nums">{t("durationValue", { minutes })}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{t("ai")}</dt>
          <dd className="tabular-nums">{t("aiValue", { used: search.aiRequests, budget: search.aiRequestBudget })}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{t("sites")}</dt>
          <dd className="tabular-nums">{search.sitesChecked}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        {search.leadsNew > 0 ? (
          <Button nativeButton={false} render={<Link href={searchLeadsPath(search.id)} />}>
            {t("viewNew", { count: search.leadsNew })}
            <ChevronRightIcon data-icon="inline-end" aria-hidden />
          </Button>
        ) : null}
        {search.icpId ? <RelaunchButton icpId={search.icpId} /> : null}
      </div>
      <AnalyseBest searchId={search.id} timelineBatchId={batchIdOf(search)} />
    </section>
  );
};

const SearchAttribution = ({ osm }: { osm: boolean }) => {
  const isDemo = useIsDemo();
  if (isDemo) return <DemoDataAttribution />;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <OvertureAttribution />
      {osm ? <OsmAttribution /> : null}
    </div>
  );
};

const RelaunchButton = ({ icpId }: { icpId: string }) => {
  const t = useTranslations("searches.run");
  const isDemo = useIsDemo();
  if (isDemo) {
    return (
      <DemoLock locked>
        <Button variant="outline" disabled>
          {t("relaunch")}
        </Button>
      </DemoLock>
    );
  }
  return (
    <Button variant="outline" nativeButton={false} render={<Link href={newSearchPath(icpId)} />}>
      {t("relaunch")}
    </Button>
  );
};

// the batch the search started itself: the timeline already links to it
const batchIdOf = (search: Search) => {
  const batchId = search.progress.steps.find((step) => step.key === "deep_search")?.params.batchId;
  return typeof batchId === "string" ? batchId : null;
};

// a link to the search's batch once it has one; else the launch, while an analysis is left today
const AnalyseBest = ({ searchId, timelineBatchId }: { searchId: string; timelineBatchId: string | null }) => {
  const t = useTranslations("searches.run");
  const trpc = useTRPC();
  const router = useRouter();
  const toMessage = useErrorMessage();
  const { data: latest } = useQuery(trpc.deepSearch.getLatestBatch.queryOptions({ searchId }));
  const { data: budget } = useQuery(trpc.deepSearch.getBudget.queryOptions());
  const start = useStartBestDeepSearch();
  const isDemo = useIsDemo();
  const [isLeaving, setIsLeaving] = useState(false);
  if (latest === undefined) return null;
  // a batch the task never started gave its units back: the launch shows again
  const startFailed = latest?.analyses.every((row) => row.status === "failed" && row.errorKey === DEEP_ERROR_KEYS.startFailed);
  if (latest && !startFailed) {
    if (latest.batchId === timelineBatchId) return null;
    return (
      <div className="border-t pt-4">
        <Link
          href={analysisPath(searchId, latest.batchId)}
          className="inline-flex w-fit items-center gap-0.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("followDeep")}
          <ChevronRightIcon aria-hidden className="size-4" />
        </Link>
      </div>
    );
  }
  if (!budget || budget.remaining === 0) return null;
  const count = Math.min(DEEP_BATCH_MAX, budget.remaining);
  const onStart = () =>
    start.mutate(
      { searchId },
      {
        onSuccess: (result) => {
          setIsLeaving(true);
          router.push(analysisPath(result.searchId, result.batchId));
        },
        onError: (error) => toast.error(toMessage(error)),
      },
    );
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-4">
      <DemoLock locked={isDemo}>
        <Button variant="outline" onClick={onStart} disabled={isDemo || start.isPending || isLeaving}>
          <AppWindowIcon data-icon="inline-start" aria-hidden />
          {t("analyseBest", { count })}
        </Button>
      </DemoLock>
      {isDemo ? null : <span className="text-sm text-muted-foreground">{t("analyseBestHint", { count: budget.remaining })}</span>}
    </div>
  );
};

interface BodyProps {
  search: Search;
  found: readonly FoundLead[];
  live: RunMetadata;
}

const RunBody = ({ search, found, live }: BodyProps) => {
  const t = useTranslations("searches.run");
  const tRoot = useTranslations();
  const isActive = ACTIVE_STATUSES.includes(search.status);
  const progress = live.progress ?? search.progress;
  const counters = { ...search, ...live.counters };
  const liveFound = live.found ?? found;
  const step = currentStep(progress)?.key;
  const reading = isActive && (step === "read_sites" || step === "score");
  const errorKey = search.errorKey as Parameters<typeof tRoot>[0] | null;
  const errorMessage = errorKey && tRoot.has(errorKey) ? tRoot(errorKey) : null;
  const isEnded = !isActive;

  return (
    <div className="grid gap-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-6">
          {search.status === "completed" && search.leadsFound > 0 ? <CompletedSummary search={search} /> : null}
          {isActive ? (
            <div className="grid grid-cols-3 gap-4 rounded-xl border bg-card px-5 py-4 lg:hidden">
              <Stat value={counters.aiRequests} label={t("stats.ai")} />
              <Stat value={counters.sitesChecked} label={t("stats.sites")} />
              <Stat value={liveFound.length} label={t("stats.scored")} />
            </div>
          ) : null}
          {isEnded && search.leadsFound === 0 ? (
            <p className="rounded-xl border bg-card px-5 py-4 text-sm text-pretty">
              {search.status === "canceled" ? t("canceledNote") : t("noLeads")}
              {search.countsTowardCap ? null : <span className="text-muted-foreground"> {t("notCounted")}</span>}
            </p>
          ) : null}
          <StepTimeline progress={progress} providerMessage={search.status === "failed" ? errorMessage : null} searchId={search.id} />
        </div>
        <div className={isActive ? "hidden gap-6 lg:grid" : "grid gap-6"}>
          <UsageCard
            aiRequests={counters.aiRequests}
            aiRequestBudget={search.aiRequestBudget}
            pagesFetched={counters.pagesFetched}
            sitesChecked={counters.sitesChecked}
            providers={search.providersUsed}
            release={search.placesRelease}
          />
          <FoundCard found={isActive ? liveFound : liveFound.slice(0, FOUND_WHEN_ENDED)} total={isActive ? liveFound.length : search.leadsFound} reading={reading} />
        </div>
      </div>
      <SearchAttribution osm={search.sources.includes("osm")} />
    </div>
  );
};

const SearchIdView = ({ searchId }: Props) => {
  const t = useTranslations("searches.run");
  const trpc = useTRPC();
  const toMessage = useErrorMessage();
  // the launch hands its token over in memory; a reload or a second tab asks the server
  const [handedOver] = useState(() => takeLiveToken(searchId));
  const { data: search } = useSuspenseQuery({
    ...trpc.leadSearches.getOne.queryOptions({ id: searchId }),
    // without a run to watch yet (queued, token refused), the row itself is polled
    refetchInterval: (query) => {
      const row = query.state.data;
      return row && ACTIVE_STATUSES.includes(row.status) && !handedOver ? LIST_ACTIVE_POLL_MS : false;
    },
  });
  const { data: foundRows } = useSuspenseQuery(trpc.leadSearches.getFoundLeads.queryOptions({ id: searchId }));
  const isActive = !!search && ACTIVE_STATUSES.includes(search.status);
  const { data: fetchedToken } = useQuery({
    ...trpc.leadSearches.getLiveToken.queryOptions({ id: searchId }),
    enabled: isActive && !handedOver,
  });
  const live = isActive ? (handedOver ?? fetchedToken ?? null) : null;

  const invalidateFinished = useInvalidateFinishedSearch();
  const onComplete = useCallback(() => void invalidateFinished(searchId), [invalidateFinished, searchId]);
  const cancel = useCancelLeadSearch();
  const [ConfirmDialog, confirm] = useConfirm({
    title: t("cancelTitle"),
    description: t("cancelDescription"),
    confirmLabel: t("cancelConfirm"),
    cancelLabel: t("cancelKeep"),
    variant: "destructive",
  });

  if (!search) return <SearchNotFound />;

  const found = toFound(foundRows);
  const onCancel = async () => {
    if (!(await confirm())) return;
    cancel.mutate(
      { id: search.id },
      {
        onSuccess: () => toast.success(t("canceled")),
        onError: (error) => toast.error(toMessage(error)),
      },
    );
  };

  const cancelButton = (className: string) => (
    <Button variant="destructive-outline" className={className} onClick={onCancel} disabled={cancel.isPending}>
      <BanIcon data-icon="inline-start" aria-hidden />
      {cancel.isPending ? t("canceling") : t("cancel")}
    </Button>
  );

  return (
    <>
      <ConfirmDialog />
      <PageHeader
        title={search.icpSnapshot.name}
        badge={<RunStatusBadge status={search.status} />}
        description={<LaunchedLine search={search} />}
        actions={isActive ? cancelButton("hidden sm:inline-flex") : null}
      />
      {live ? (
        <RunProgress live={live} onComplete={onComplete}>
          {(metadata) => <RunBody search={search} found={found} live={metadata} />}
        </RunProgress>
      ) : (
        <RunBody search={search} found={found} live={{}} />
      )}
      {isActive ? cancelButton("w-full sm:hidden") : null}
    </>
  );
};

export default SearchIdView;

export const SearchIdViewLoading = () => <LoadingState variant="panel" className="min-h-96" />;

export const SearchIdViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("searches.run");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const SearchIdSection = ({ searchId }: Props) => (
  <QueryBoundary loading={<SearchIdViewLoading />} error={(retry) => <SearchIdViewError onRetry={retry} />}>
    <SearchIdView searchId={searchId} />
  </QueryBoundary>
);
