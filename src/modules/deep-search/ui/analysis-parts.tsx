"use client";

import {
  CheckIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  ClockIcon,
  EyeIcon,
  FileSearchIcon,
  GlobeIcon,
  HandIcon,
  InfoIcon,
  type LucideIcon,
  MousePointerClickIcon,
  SearchIcon,
  ShieldOffIcon,
  SkipForwardIcon,
  Undo2Icon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { ScoreBadge } from "@/components/shared/score-badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

import { DEEP_STATUS_LABEL_KEYS, type DeepPauseReason, type DeepStatus, ENDED_DEEP_STATUSES, LIVE_DEEP_STATUSES } from "../constants";
import { formatClock } from "../lib/budget";
import { journalLine } from "../lib/journal";
import type { DeepFinding as Finding, DeepStep } from "../schemas";

export interface QueueEntry {
  id: string;
  position: number;
  companyName: string;
  status: DeepStatus;
  scoreBefore: number | null;
  scoreNow: number | null;
}

// one card per lead of the batch; a finished one shows its score move in mono
export const QueueRow = ({ entries, selectedId, onSelect }: { entries: QueueEntry[]; selectedId: string | null; onSelect?: (id: string) => void }) => {
  const t = useTranslations();
  return (
    <ol aria-label={t("deepSearch.queueLabel")} className="grid gap-2.5 md:grid-flow-col md:auto-cols-fr">
      {entries.map((entry) => {
        const selected = entry.id === selectedId;
        const ended = ENDED_DEEP_STATUSES.includes(entry.status);
        const moved = ended && entry.scoreBefore !== null && entry.scoreNow !== null && entry.status !== "failed";
        const body = (
          <>
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-md border font-mono text-[13px]",
                selected ? "border-primary bg-primary text-primary-foreground" : ended ? "border-success/40 text-success" : "bg-background",
              )}
            >
              {ended && entry.status !== "failed" && entry.status !== "canceled" ? <CheckIcon aria-hidden className="size-3.5" /> : entry.position + 1}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{entry.companyName}</span>
            <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
              {moved ? (
                <span className="font-mono text-foreground">
                  {entry.scoreBefore} → {entry.scoreNow}
                </span>
              ) : (
                t(DEEP_STATUS_LABEL_KEYS[entry.status])
              )}
            </span>
          </>
        );
        const className = cn(
          "flex w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left",
          selected && "border-primary ring-1 ring-primary",
        );
        return (
          <li key={entry.id}>
            {onSelect ? (
              <button type="button" aria-pressed={selected} onClick={() => onSelect(entry.id)} className={cn(className, "outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50")}>
                {body}
              </button>
            ) : (
              <div aria-current={selected ? "step" : undefined} className={className}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
};

export type StripMode = "queued" | "agent" | "waiting" | "takenOver" | "closed";

interface StripProps {
  mode: StripMode;
  pauseReason: DeepPauseReason | null;
  elapsed: number;
  limit: number;
  companyName: string;
  // desktop only: no take-over or skip on a phone
  canControl: boolean;
  pending: boolean;
  onTakeOver: () => void;
  onHandBack: () => void;
  onSkip: () => void;
}

const Timer = ({ elapsed, limit, className }: { elapsed: number; limit: number; className?: string }) => {
  const t = useTranslations("deepSearch.strip");
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-sm tabular-nums", className)}>
      <ClockIcon aria-hidden className="size-4" />
      <span className="sr-only">{t("timerLabel")}</span>
      {t("timer", { elapsed: formatClock(elapsed), limit: formatClock(limit) })}
    </span>
  );
};

const b = (chunks: ReactNode) => <strong className="font-semibold">{chunks}</strong>;

// the band above the browser: who drives, for how long, and the one action that changes it
export const ControlStrip = ({ mode, pauseReason, elapsed, limit, companyName, canControl, pending, onTakeOver, onHandBack, onSkip }: StripProps) => {
  const t = useTranslations("deepSearch");

  if (mode === "waiting") {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[color-mix(in_oklab,var(--warning)_35%,var(--border))] bg-[color-mix(in_oklab,var(--warning)_8%,var(--background))] px-4 py-3">
        <HandIcon aria-hidden className="size-5 shrink-0 text-warning" />
        <p role="status" className="min-w-0 flex-1 text-sm text-pretty">
          {t.rich("strip.yourTurn", { b, reason: t(`pause.${pauseReason ?? "page_error"}`) })}
        </p>
        <Timer elapsed={elapsed} limit={limit} className="text-muted-foreground" />
        {canControl ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={onSkip} disabled={pending}>
              <SkipForwardIcon data-icon="inline-start" aria-hidden />
              {t("strip.skip")}
            </Button>
            <Button onClick={onTakeOver} disabled={pending}>
              <HandIcon data-icon="inline-start" aria-hidden />
              {t("strip.takeOver")}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  if (mode === "takenOver") {
    return (
      <div className="grid gap-1 bg-primary px-4 py-3 text-primary-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <HandIcon aria-hidden className="size-5 shrink-0" />
          <p role="status" className="min-w-0 flex-1 text-sm text-pretty">
            {t.rich("strip.takenOver", { b })}
          </p>
          <Timer elapsed={elapsed} limit={limit} />
          <Button onClick={onHandBack} disabled={pending} className="bg-background text-primary hover:bg-background/90">
            <Undo2Icon data-icon="inline-start" aria-hidden />
            {t("strip.handBack")}
          </Button>
        </div>
        <p className="pl-9 text-[13px] text-primary-foreground/85">{t("strip.takenOverNote")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-muted px-4 py-2.5">
      {mode === "agent" ? (
        <>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1 text-sm font-medium text-accent-foreground">
            <EyeIcon aria-hidden className="size-4" />
            {t("strip.agentBrowsing")}
          </span>
          <span className="hidden text-sm text-muted-foreground sm:inline">{t("strip.readOnly")}</span>
        </>
      ) : mode === "closed" ? (
        <>
          <span className="text-sm text-muted-foreground">{t("strip.sessionClosed")}</span>
          <span className="truncate text-sm text-muted-foreground">{companyName}</span>
        </>
      ) : (
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner aria-hidden className="size-4" />
          {t("strip.queued")}
        </span>
      )}
      <span className="flex-1" />
      {mode === "queued" ? null : <Timer elapsed={elapsed} limit={limit} className="text-muted-foreground" />}
      {mode === "agent" && canControl ? (
        <Button variant="outline" onClick={onTakeOver} disabled={pending}>
          <HandIcon data-icon="inline-start" aria-hidden />
          {t("strip.takeOver")}
        </Button>
      ) : null}
    </div>
  );
};

const STEP_ICONS: Record<DeepStep["kind"], LucideIcon> = {
  navigate: GlobeIcon,
  check: FileSearchIcon,
  finding: CircleAlertIcon,
  pause: HandIcon,
  takeover: HandIcon,
  handback: MousePointerClickIcon,
  skip: SkipForwardIcon,
  error: ShieldOffIcon,
};

interface JournalProps {
  steps: readonly DeepStep[];
  companyName: string | null;
  // the agent is still at work: the last row is the current one
  running: boolean;
  short?: boolean;
  // the replay: every row seeks the video, the row it is on is marked, the ones still ahead are muted
  replay?: { currentIndex: number; hint: string; onSeek: (at: number) => void };
}

export const JournalCard = ({ steps, companyName, running, short = false, replay }: JournalProps) => {
  const t = useTranslations("deepSearch");
  const tRoot = useTranslations();
  type MessageKey = Parameters<typeof t>[0];

  return (
    <section aria-labelledby="journal" className="rounded-xl border bg-card">
      <div className="flex items-baseline justify-between gap-3 border-b px-5 py-4">
        <h2 id="journal" className="text-sm font-semibold">
          {short ? t("journal.shortTitle") : t("journal.title")}
        </h2>
        {replay ? (
          <span className="text-sm text-muted-foreground">{replay.hint}</span>
        ) : companyName ? (
          <span className="truncate text-sm text-muted-foreground">{companyName}</span>
        ) : null}
      </div>
      {steps.length === 0 ? (
        <p className="px-5 py-5 text-sm text-muted-foreground">{t("journal.empty")}</p>
      ) : (
        <ol aria-live={replay ? "off" : "polite"} className="grid px-3 py-2">
          {steps.map((step, index) => {
            const line = journalLine(step);
            if (line.kind === "unknown") return null;
            const current = replay ? index === replay.currentIndex : running && index === steps.length - 1 && step.kind !== "pause";
            const ahead = replay ? index > replay.currentIndex : false;
            const amber = step.kind === "pause" || (step.kind === "error" && step.messageKey === "expired");
            const Icon = current && !replay ? null : line.kind === "finding" ? CircleAlertIcon : step.messageKey === "searchSocial" ? SearchIcon : step.messageKey === "expired" ? ClockIcon : STEP_ICONS[step.kind];
            const key = line.kind === "message" ? (`journal.messages.${line.key}` as MessageKey) : null;
            const rowClass = cn(
              "grid grid-cols-[2.75rem_1.25rem_1fr] items-start gap-x-3 rounded-lg px-2 py-2.5 text-sm",
              current && "bg-accent/60",
              ahead && "text-muted-foreground",
            );
            const content = (
              <>
                <span className="font-mono text-muted-foreground tabular-nums">{formatClock(step.at)}</span>
                <span className={cn("mt-0.5 flex", line.kind === "finding" ? "text-primary" : amber ? "text-warning" : "text-muted-foreground")}>
                  {Icon ? <Icon aria-hidden className="size-4" /> : <Spinner aria-hidden className="size-4" />}
                </span>
                <span className="text-pretty">
                  {line.kind === "finding"
                    ? b(tRoot(`deepSearch.findings.${line.finding}`))
                    : key && t.has(key)
                      ? t.rich(key, { ...line.values, b })
                      : null}
                </span>
              </>
            );
            return (
              <li key={`${step.at}-${index}`} className={cn(index > 0 && "border-t border-border/70")}>
                {replay ? (
                  <button
                    type="button"
                    onClick={() => replay.onSeek(step.at)}
                    aria-current={current ? "step" : undefined}
                    className={cn(rowClass, "w-full text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50")}
                  >
                    {content}
                  </button>
                ) : (
                  <div className={rowClass}>{content}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};

interface FoundProps {
  findings: readonly Finding[];
  scoreBefore: number | null;
  scoreNow: number | null;
}

export const FoundCard = ({ findings, scoreBefore, scoreNow }: FoundProps) => {
  const t = useTranslations("deepSearch");
  return (
    <section aria-labelledby="trouve" className="rounded-xl border bg-card">
      <div className="flex items-baseline justify-between gap-3 border-b px-5 py-4">
        <h2 id="trouve" className="text-sm font-semibold">
          {t("found.title")}
        </h2>
        <span className="text-sm text-muted-foreground">{t("found.provisional")}</span>
      </div>
      <div className="grid gap-3 px-5 py-4">
        {findings.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("found.empty")}</p>
        ) : (
          <ul className="grid gap-2.5">
            {findings.map((finding) => (
              <li key={finding.key} className="flex items-center gap-2.5 text-sm">
                <CircleAlertIcon aria-hidden className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">{t(`findings.${finding.key}`)}</span>
                <FindingPoints finding={finding} />
              </li>
            ))}
          </ul>
        )}
        {scoreBefore !== null ? (
          <div className="flex items-center justify-between gap-3 border-t pt-3 text-sm">
            <span>{t("found.score")}</span>
            <span className="flex items-center gap-2">
              <ScoreBadge score={scoreBefore} />
              <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
              <ScoreBadge score={scoreNow ?? scoreBefore} />
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
};

const FindingPoints = ({ finding }: { finding: Finding }) => {
  const t = useTranslations("deepSearch.found");
  if (finding.counted) return <span className="text-muted-foreground">{t("counted")}</span>;
  if (finding.points === 0) return <span className="text-muted-foreground">{t("evidenceOnly")}</span>;
  return <span className="rounded-sm bg-accent px-1.5 font-mono font-medium text-accent-foreground tabular-nums">{t("points", { points: finding.points })}</span>;
};

export const MobileControlNote = () => {
  const t = useTranslations("deepSearch.strip");
  return (
    <p className="flex items-start gap-2.5 rounded-xl border bg-muted px-4 py-3 text-sm text-pretty">
      <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
      {t("mobileTakeOver")}
    </p>
  );
};

export const isLive = (status: DeepStatus) => LIVE_DEEP_STATUSES.includes(status);
