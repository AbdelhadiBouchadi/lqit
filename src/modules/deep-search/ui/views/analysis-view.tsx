"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { BanIcon, ChevronLeftIcon, LoaderCircleIcon, ScanSearchIcon } from "lucide-react";
import Link from "next/link";
import { useNow, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { PageHeader } from "@/components/shared/page-header";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/use-confirm";
import { useErrorMessage } from "@/hooks/use-error-message";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { searchPath } from "@/modules/lead-searches/constants";
import { useTRPC } from "@/trpc/client";

import { ACTIVE_DEEP_STATUSES, DEEP_ACTIVE_POLL_MS } from "../../constants";
import { useHandBack, useInvalidateFinishedDeep, useSkipStep, useStopDeepSearch, useTakeOver } from "../../hooks/use-deep-search-mutations";
import { useReplayClock } from "../../hooks/use-replay-clock";
import { elapsedSeconds } from "../../lib/budget";
import { journalLine } from "../../lib/journal";
import { controlOf, type DeepMetadata } from "../../lib/live-metadata";
import { findingsAt, scoreAt, stepIndexAt } from "../../lib/replay";
import type { DeepFinding } from "../../schemas";
import type { DeepAnalysis, DeepBatch, DeepBudget } from "../../types";
import { ControlStrip, FoundCard, isLive, JournalCard, MobileControlNote, type QueueEntry, QueueRow, type StripMode } from "../analysis-parts";
import { DeepSearchProgress } from "../deep-search-progress";
import { DoneSummary } from "../done-summary";
import { LiveViewFrame } from "../live-view-frame";
import { ReplayPlayer } from "../replay-player";
import { SessionEnded } from "../session-ended";

interface Props {
  searchId: string;
  batchId: string | null;
}

// the findings of a stored analysis, read back from its journal; the live ones come from the run
const storedFindings = (analysis: DeepAnalysis): DeepFinding[] =>
  analysis.steps.flatMap((step) => {
    const line = journalLine(step);
    return line.kind === "finding" ? [{ analysisId: analysis.id, key: line.finding, points: line.points, counted: line.counted }] : [];
  });

const useBatch = ({ searchId, batchId }: Props) => {
  const trpc = useTRPC();
  const options = batchId ? trpc.deepSearch.getBatch.queryOptions({ batchId }) : trpc.deepSearch.getLatestBatch.queryOptions({ searchId });
  // the rows carry who drives and the pause reason: polled while the batch is alive, the run's metadata fills the gaps
  return useSuspenseQuery({ ...options, refetchInterval: (query) => (query.state.data?.active ? DEEP_ACTIVE_POLL_MS : false) } as typeof options);
};

interface BodyProps {
  batch: DeepBatch;
  budget: DeepBudget;
  live: DeepMetadata;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const AnalysisBody = ({ batch, budget, live, selectedId, onSelect }: BodyProps) => {
  const t = useTranslations("deepSearch");
  const toMessage = useErrorMessage();
  const isMobile = useIsMobile();
  const now = useNow({ updateInterval: 1000 });
  const [disconnected, setDisconnected] = useState<string | null>(null);
  const takeOver = useTakeOver();
  const handBack = useHandBack();
  const skip = useSkipStep();
  const pending = takeOver.isPending || handBack.isPending || skip.isPending;

  const queueOf = new Map((live.queue ?? []).map((item) => [item.analysisId, item]));
  const analyses = batch.analyses.map((row) => {
    const item = queueOf.get(row.id);
    // the stored row wins once it has ended: the run may not have published its last word
    return item && ACTIVE_DEEP_STATUSES.includes(row.status) ? { ...row, status: item.status } : row;
  });
  const entries: QueueEntry[] = analyses.map((row) => ({
    id: row.id,
    position: row.position,
    companyName: row.companyName,
    status: row.status,
    scoreBefore: queueOf.get(row.id)?.scoreBefore ?? row.scoreBefore ?? row.leadScore,
    scoreNow: queueOf.get(row.id)?.scoreNow ?? row.scoreAfter ?? row.leadScore,
  }));

  const liveRow = analyses.find((row) => row.id === live.current?.analysisId) ?? analyses.find((row) => isLive(row.status));
  const active = batch.active;
  const selected =
    (active ? liveRow : null) ??
    analyses.find((row) => row.id === selectedId) ??
    analyses.find((row) => row.status === "queued") ??
    analyses.at(-1);
  if (!selected) return null;
  const entry = entries.find((row) => row.id === selected.id);

  const current = live.current?.analysisId === selected.id ? live.current : null;
  const { control, pauseReason } = controlOf(selected, current);
  const startedAt = current?.startedAt ?? selected.startedAt;
  const elapsed = selected.endedAt ? elapsedSeconds(startedAt, selected.endedAt, budget.sessionSeconds) : elapsedSeconds(startedAt, now, budget.sessionSeconds);

  const liveSteps = (live.journal ?? []).filter((row) => row.analysisId === selected.id);
  const steps = liveSteps.length > selected.steps.length ? liveSteps : selected.steps;
  const liveFindings = (live.findings ?? []).filter((row) => row.analysisId === selected.id);
  const findings = liveFindings.length ? liveFindings : storedFindings(selected);
  const ended = !ACTIVE_DEEP_STATUSES.includes(selected.status) || disconnected === selected.id;

  const mode: StripMode = ended
    ? "closed"
    : selected.status === "queued"
      ? "queued"
      : control === "user" || selected.status === "waiting_user"
        ? pauseReason && pauseReason !== "user"
          ? "waiting"
          : "takenOver"
        : "agent";
  const canControl = !isMobile;
  const run = (mutation: typeof takeOver, success: string) =>
    mutation.mutate({ analysisId: selected.id }, { onSuccess: () => toast.success(success), onError: (error) => toast.error(toMessage(error)) });

  const endedReason = disconnected === selected.id && ACTIVE_DEEP_STATUSES.includes(selected.status) ? "disconnected" : selected.status;
  const showPanel = ended && endedReason !== "done";

  return (
    <div className="grid gap-5">
      <QueueRow entries={entries} selectedId={selected.id} onSelect={active ? undefined : onSelect} />
      {!active ? <DoneSummary searchId={batch.searchId} analyses={analyses} budget={budget} /> : null}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {active || showPanel ? (
          <div className={cn("overflow-hidden rounded-xl border bg-card", mode === "takenOver" && "ring-2 ring-primary")}>
            <ControlStrip
              mode={mode}
              pauseReason={pauseReason}
              elapsed={elapsed}
              limit={budget.sessionSeconds}
              companyName={selected.companyName}
              canControl={canControl}
              pending={pending}
              onTakeOver={() => run(takeOver, t("toasts.takenOver"))}
              onHandBack={() => run(handBack, t("toasts.handedBack"))}
              onSkip={() => run(skip, t("toasts.skipped"))}
            />
            {showPanel ? (
              <SessionEnded
                reason={endedReason as "expired" | "failed" | "canceled" | "disconnected"}
                leadId={selected.leadId}
                companyName={selected.companyName}
                evidenceCount={findings.length}
                minutes={Math.round(budget.sessionSeconds / 60)}
              />
            ) : isLive(selected.status) ? (
              <LiveViewFrame analysisId={selected.id} interactive={mode === "takenOver" && canControl} onDisconnected={() => setDisconnected(selected.id)} />
            ) : (
              <div className="h-72 bg-muted" />
            )}
          </div>
        ) : null}
        <div className={cn("grid gap-5", !(active || showPanel) && "lg:col-span-2 lg:grid-cols-2")}>
          {isMobile && active ? <MobileControlNote /> : null}
          <JournalCard steps={steps} companyName={selected.companyName} running={!ended && mode === "agent"} short={mode === "waiting" || mode === "takenOver"} />
          <FoundCard findings={findings} scoreBefore={entry?.scoreBefore ?? null} scoreNow={entry?.scoreNow ?? null} />
        </div>
      </div>
    </div>
  );
};

type Replay = NonNullable<DeepBatch["replay"]>;

// the demo's recorded batch: the first analysis plays back from the video, the second waits its turn as it did live
const ReplayBody = ({ batch, budget, replay }: { batch: DeepBatch; budget: DeepBudget; replay: Replay }) => {
  const t = useTranslations("demo.replay");
  const tDeep = useTranslations("deepSearch");
  const clock =useReplayClock(replay.durationSeconds);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const analyses = batch.analyses.toSorted((a, b) => a.position - b.position);
  const recorded = analyses[0];
  if (!recorded) return null;

  const done = clock.ended;
  const before = recorded.scoreBefore ?? recorded.leadScore;
  const after = recorded.scoreAfter ?? before;
  const entries: QueueEntry[] = analyses.map((row) => {
    const isRecorded = row.id === recorded.id;
    return {
      id: row.id,
      position: row.position,
      companyName: row.companyName,
      status: done ? row.status : isRecorded ? "running" : "queued",
      scoreBefore: isRecorded ? before : (row.scoreBefore ?? row.leadScore),
      scoreNow: isRecorded ? (done ? after : scoreAt(row.steps, clock.time, before, after)) : (row.scoreAfter ?? row.leadScore),
    };
  });
  // the other rows open once the recording has played to its end, as they would have live
  const selected = (done ? analyses.find((row) => row.id === selectedId) : null) ?? recorded;
  const onRecorded = selected.id === recorded.id;
  const entry = entries.find((row) => row.id === selected.id);
  const playedFindings = findingsAt(recorded.id, recorded.steps, clock.time);
  const latest = playedFindings.at(-1);
  // the text changes only on a new finding or at the end, so the clock's ticks stay silent
  const announcement = done
    ? t("announceDone", { before, after })
    : latest
      ? t("announceFinding", { label: tDeep(`findings.${latest.key}`) })
      : "";

  return (
    <div className="grid gap-5">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <QueueRow entries={entries} selectedId={selected.id} onSelect={done ? setSelectedId : undefined} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <ReplayPlayer clock={clock} replay={replay} />
        <div className="grid gap-5">
          <JournalCard
            steps={selected.steps}
            companyName={selected.companyName}
            running={false}
            replay={onRecorded ? { currentIndex: stepIndexAt(selected.steps, clock.time), hint: t("seekHint"), onSeek: clock.seek } : undefined}
          />
          <FoundCard
            findings={onRecorded ? playedFindings : storedFindings(selected)}
            scoreBefore={entry?.scoreBefore ?? null}
            scoreNow={entry?.scoreNow ?? null}
          />
        </div>
      </div>
      {/* under the player, not above it: the page must not jump when the recording ends */}
      {done ? <DoneSummary searchId={batch.searchId} analyses={analyses} budget={budget} /> : null}
    </div>
  );
};

export const AnalysisNotFound = ({ searchId }: { searchId: string }) => {
  const t = useTranslations("deepSearch");
  return (
    <EmptyState
      icon={ScanSearchIcon}
      title={t("notFound.title")}
      description={t("notFound.description")}
      action={
        <Button variant="outline" nativeButton={false} render={<Link href={searchPath(searchId)} />}>
          {t("back")}
        </Button>
      }
    />
  );
};

const AnalysisView = ({ searchId, batchId }: Props) => {
  const t = useTranslations("deepSearch");
  const tDemo = useTranslations("demo.replay");
  const trpc = useTRPC();
  const toMessage = useErrorMessage();
  const { data: batch } = useBatch({ searchId, batchId });
  const { data: budget } = useSuspenseQuery(trpc.deepSearch.getBudget.queryOptions());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: live } = useQuery({
    ...trpc.deepSearch.getLiveToken.queryOptions({ batchId: batch?.batchId ?? "" }),
    enabled: !!batch?.active,
  });
  const invalidateFinished = useInvalidateFinishedDeep();
  const onComplete = useCallback(() => void invalidateFinished(), [invalidateFinished]);
  const stop = useStopDeepSearch();
  // the row poll can see the batch end before the run's completion does: the end refreshes the budget and the leads either way
  const wasActive = useRef(!!batch?.active);
  const isActive = !!batch?.active;
  useEffect(() => {
    if (wasActive.current && !isActive) void invalidateFinished();
    wasActive.current = isActive;
  }, [isActive, invalidateFinished]);
  const [ConfirmDialog, confirm] = useConfirm({
    title: t("stopConfirm.title"),
    description: t("stopConfirm.description"),
    confirmLabel: t("stopConfirm.confirm"),
    cancelLabel: t("stopConfirm.keep"),
    variant: "destructive",
  });

  if (!batch) return <AnalysisNotFound searchId={searchId} />;

  const onStop = async () => {
    if (!(await confirm())) return;
    stop.mutate({ batchId: batch.batchId }, { onSuccess: () => toast.success(t("stopped")), onError: (error) => toast.error(toMessage(error)) });
  };
  const liveBadge = batch.replay ? (
    <Badge variant="run-queued">{tDemo("badge")}</Badge>
  ) : batch.active ? (
    <Badge variant="run-running">
      <LoaderCircleIcon aria-hidden className="motion-safe:animate-spin" />
      {t("live")}
    </Badge>
  ) : null;
  const minutes = Math.round(budget.sessionSeconds / 60);
  const body = (metadata: DeepMetadata) =>
    batch.replay ? <ReplayBody batch={batch} budget={budget} replay={batch.replay} /> : <AnalysisBody batch={batch} budget={budget} live={metadata} selectedId={selectedId} onSelect={setSelectedId} />;

  return (
    <>
      <ConfirmDialog />
      <div className="flex items-center justify-between gap-3 md:hidden">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" nativeButton={false} render={<Link href={searchPath(searchId)} aria-label={t("back")} />}>
            <ChevronLeftIcon aria-hidden />
          </Button>
          <h1 className="font-display text-lg font-semibold">{t("mobileTitle")}</h1>
        </div>
        {liveBadge}
      </div>
      <PageHeader
        className="hidden md:flex"
        title={t("title")}
        badge={liveBadge}
        description={t("subtitle", { name: batch.icpName, count: batch.analyses.length, minutes })}
        actions={
          batch.active ? (
            <Button variant="destructive-outline" onClick={onStop} disabled={stop.isPending}>
              <BanIcon data-icon="inline-start" aria-hidden />
              {stop.isPending ? t("stopping") : t("stop")}
            </Button>
          ) : null
        }
      />
      {batch.active && live ? <DeepSearchProgress live={live} onComplete={onComplete}>{body}</DeepSearchProgress> : body({})}
      {batch.active ? (
        <Button variant="destructive-outline" className="w-full md:hidden" onClick={onStop} disabled={stop.isPending}>
          <BanIcon data-icon="inline-start" aria-hidden />
          {stop.isPending ? t("stopping") : t("stop")}
        </Button>
      ) : null}
    </>
  );
};

export default AnalysisView;

export const AnalysisViewLoading = () => <LoadingState variant="panel" className="min-h-96" />;

export const AnalysisViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("deepSearch");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} />;
};

export const AnalysisSection = (props: Props) => (
  <QueryBoundary loading={<AnalysisViewLoading />} error={(retry) => <AnalysisViewError onRetry={retry} />}>
    <AnalysisView {...props} />
  </QueryBoundary>
);
