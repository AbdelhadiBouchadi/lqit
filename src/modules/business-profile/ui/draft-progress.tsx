"use client";

import { useRealtimeRun } from "@trigger.dev/react-hooks";
import { CheckIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import type { draftBusinessProfileTask } from "@/trigger/draft-business-profile";

import { MAX_DRAFT_PAGES } from "../constants";
import { type DraftProgress, readDraftProgress } from "../lib/draft-progress";

type RowState = "done" | "current" | "pending";

interface Props {
  // null while the run id isn't known yet: the list waits on «Accueil»
  live: { runId: string; publicAccessToken: string } | null;
  onComplete: () => void;
}

const EMPTY: DraftProgress = { pages: [], current: "/", stage: "reading" };

const Row = ({ state, label, seconds, isLast }: { state: RowState; label: string; seconds?: number; isLast: boolean }) => {
  const t = useTranslations("businessProfile.reading");
  const format = useFormatter();
  const suffix = { done: t("doneSuffix"), current: t("currentSuffix"), pending: t("pendingSuffix") }[state];

  return (
    <li className="relative flex items-center gap-3.5 py-1.5">
      {isLast ? null : <span aria-hidden className="absolute top-9 bottom-[-6px] left-[17px] w-0.5 bg-primary/30" />}
      <span
        aria-hidden
        className={cn(
          "relative flex size-9 shrink-0 items-center justify-center rounded-md border",
          state === "done" && "border-transparent bg-primary text-primary-foreground",
          state === "current" && "border-primary bg-background text-primary ring-3 ring-primary/15",
          state === "pending" && "border-border bg-background",
        )}
      >
        {state === "done" ? <CheckIcon className="size-4" /> : null}
        {state === "current" ? <Spinner className="size-4" /> : null}
      </span>
      <span className={cn("flex-1 text-[15px]", state === "pending" ? "text-muted-foreground" : "font-medium")}>
        {label}
        <span className="sr-only">{suffix}</span>
      </span>
      {seconds !== undefined ? (
        <span className="text-sm text-muted-foreground tabular-nums">
          {t("seconds", { seconds: format.number(seconds, "integer") })}
        </span>
      ) : null}
    </li>
  );
};

const LiveRun = ({ runId, publicAccessToken, onComplete }: { runId: string; publicAccessToken: string; onComplete: () => void }) => {
  // a ref, so a new parent callback never resubscribes the stream
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  const { run } = useRealtimeRun<typeof draftBusinessProfileTask>(runId, {
    accessToken: publicAccessToken,
    skipColumns: ["payload", "output"],
    stopOnCompletion: true,
    onComplete: () => onCompleteRef.current(),
  });
  return <ProgressList progress={run ? readDraftProgress(run.metadata) : EMPTY} />;
};

const ProgressList = ({ progress }: { progress: DraftProgress }) => {
  const t = useTranslations("businessProfile.reading");
  const labelOf = (path: string) => (path === "/" || path === "" ? t("home") : path);

  const rows: { key: string; state: RowState; label: string; seconds?: number }[] = progress.pages
    .slice(0, MAX_DRAFT_PAGES)
    .map((page, index) => ({
      key: `${index}-${page.path}`,
      state: "done",
      label: labelOf(page.path),
      seconds: Math.max(1, Math.round(page.ms / 1000)),
    }));
  if (progress.stage === "reading" && progress.current !== null) {
    rows.push({ key: "current", state: "current", label: labelOf(progress.current) });
  }
  rows.push({ key: "draft", state: progress.stage === "drafting" ? "current" : "pending", label: t("drafting") });

  return (
    <ol aria-label={t("listLabel")} aria-live="polite" className="grid">
      {rows.map((row, index) => (
        <Row key={row.key} state={row.state} label={row.label} seconds={row.seconds} isLast={index === rows.length - 1} />
      ))}
    </ol>
  );
};

export const DraftProgressList = ({ live, onComplete }: Props) =>
  live ? <LiveRun key={live.runId} {...live} onComplete={onComplete} /> : <ProgressList progress={EMPTY} />;
