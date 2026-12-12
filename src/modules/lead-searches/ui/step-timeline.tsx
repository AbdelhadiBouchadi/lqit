"use client";

import { AppWindowIcon, CheckIcon, ChevronRightIcon, CircleAlertIcon, InfoIcon, MinusIcon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { analysisPath } from "@/modules/deep-search/constants";

import { providerName } from "../constants";
import { doneStepCount, stepMessage, topUpMessage } from "../lib/progress";
import type { SearchProgress, SearchStep } from "../schemas";

const elapsed = (step: SearchStep) =>
  step.startedAt && step.endedAt ? Math.max(0, (Date.parse(step.endedAt) - Date.parse(step.startedAt)) / 1000) : null;

const Marker = ({ step, index }: { step: SearchStep; index: number }) => {
  const base = "flex size-8 shrink-0 items-center justify-center rounded-lg border text-sm font-medium";
  switch (step.status) {
    case "done":
      return (
        <span className={cn(base, "border-primary bg-primary text-primary-foreground")}>
          <CheckIcon aria-hidden className="size-4" />
        </span>
      );
    case "running":
      return (
        <span className={cn(base, "border-primary bg-background text-primary ring-3 ring-primary/15")}>
          <Spinner aria-hidden className="size-4" />
        </span>
      );
    case "failed":
      return (
        <span className={cn(base, "border-destructive bg-destructive/10 text-destructive")}>
          <CircleAlertIcon aria-hidden className="size-4" />
        </span>
      );
    case "skipped":
      return (
        <span className={cn(base, "bg-muted text-muted-foreground")}>
          <MinusIcon aria-hidden className="size-4" />
        </span>
      );
    default:
      return step.key === "deep_search" ? (
        <span className={cn(base, "bg-background text-muted-foreground")}>
          <AppWindowIcon aria-hidden className="size-4" />
        </span>
      ) : (
        <span className={cn(base, "bg-background font-mono text-muted-foreground")}>{index + 1}</span>
      );
  }
};

export const StepTimeline = ({ progress, providerMessage, searchId }: { progress: SearchProgress; providerMessage?: string | null; searchId?: string }) => {
  const t = useTranslations("searches.run");
  const tRoot = useTranslations();
  // step messages carry their key from lib/progress; the union of every key is too wide to type there
  type MessageKey = Parameters<typeof tRoot>[0];
  const format = useFormatter();

  return (
    <section aria-labelledby="etapes" className="rounded-xl border bg-card">
      <div className="flex items-baseline justify-between gap-3 border-b px-5 py-4">
        <h2 id="etapes" className="text-sm font-semibold">
          {t("steps")}
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {t("stepsCount", { done: doneStepCount(progress), total: progress.steps.length })}
        </span>
      </div>
      <ol className="grid px-5 py-5">
        {progress.steps.map((step, index) => {
          const message = stepMessage(step);
          const seconds = elapsed(step);
          const isLast = index === progress.steps.length - 1;
          const events = progress.events.filter((event) => event.step === step.key);
          const read = typeof step.params.pagesRead === "number" ? step.params.pagesRead : 0;
          const planned = typeof step.params.pagesPlanned === "number" ? step.params.pagesPlanned : 0;
          return (
            <li key={step.key} className="grid grid-cols-[auto_1fr] gap-x-4" aria-current={step.status === "running" ? "step" : undefined}>
              <div className="flex flex-col items-center">
                <Marker step={step} index={index} />
                {isLast ? null : (
                  <span aria-hidden className={cn("my-1 w-0.5 flex-1", step.status === "done" ? "bg-primary" : "bg-border")} />
                )}
              </div>
              <div className={cn("grid gap-1.5", isLast ? "pb-0" : "pb-6")}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={cn("font-medium", (step.status === "pending" || step.status === "skipped") && "text-muted-foreground")}>
                    {t(`stepNames.${step.key}`)}
                    <span className="sr-only"> ({t(`stepStatus.${step.status}`)})</span>
                  </span>
                  {seconds !== null ? (
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                      {format.number(Math.round(seconds), { style: "unit", unit: "second", unitDisplay: "short" })}
                    </span>
                  ) : null}
                </div>
                {message ? <p className="text-sm text-pretty text-muted-foreground">{tRoot(message.key as MessageKey, message.values)}</p> : null}
                {step.key === "deep_search" && searchId && typeof step.params.batchId === "string" ? (
                  <Link href={analysisPath(searchId, step.params.batchId)} className="inline-flex w-fit items-center gap-0.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
                    {t("followDeep")}
                    <ChevronRightIcon aria-hidden className="size-4" />
                  </Link>
                ) : null}
                {step.key === "read_sites" && step.status === "running" && planned > 0 ? (
                  <Progress value={Math.min(100, (read / planned) * 100)} aria-label={t("stepNames.read_sites")} className="max-w-sm" />
                ) : null}
                {events.map((event) => {
                  if (event.type === "source_topup") {
                    const topUp = topUpMessage(event);
                    if (!topUp) return null;
                    const amber = event.reason === "placesError";
                    return (
                      <Alert key={event.at} variant={amber ? "warning" : "info"} className="mt-1">
                        {amber ? <CircleAlertIcon aria-hidden /> : <InfoIcon aria-hidden />}
                        <AlertDescription>{tRoot(topUp.key as MessageKey, topUp.values)}</AlertDescription>
                      </Alert>
                    );
                  }
                  return (
                    <Alert key={event.at} variant="warning" className="mt-1">
                      <CircleAlertIcon aria-hidden />
                      <AlertDescription>
                        {t("messages.fallback", {
                          from: providerName(event.from),
                          to: providerName(event.to),
                          reason: tRoot.has(`searches.run.fallbackReasons.${event.reason}` as MessageKey)
                            ? tRoot(`searches.run.fallbackReasons.${event.reason}` as MessageKey)
                            : event.reason,
                        })}
                      </AlertDescription>
                    </Alert>
                  );
                })}
                {step.status === "failed" && providerMessage ? (
                  <Alert variant="destructive" className="mt-1">
                    <CircleAlertIcon aria-hidden />
                    <AlertDescription>{providerMessage}</AlertDescription>
                  </Alert>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
