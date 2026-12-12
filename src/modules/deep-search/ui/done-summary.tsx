"use client";

import { CheckIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { ScoreBadge } from "@/components/shared/score-badge";
import { SignalBadge } from "@/components/shared/signal-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { leadPath } from "@/modules/leads/constants";

import { analysedLeadsPath, DEEP_FINDING_KEYS, type DeepFindingKey } from "../constants";
import type { DeepAnalysis, DeepBudget } from "../types";

const notSaved = (analysis: DeepAnalysis) => analysis.steps.some((step) => step.kind === "error" && step.messageKey === "notSaved");

// a save that failed wrote nothing: the journal's findings are not on the lead
const findingsOf = (analysis: DeepAnalysis): DeepFindingKey[] =>
  notSaved(analysis)
    ? []
    : analysis.steps.flatMap((step) => (step.kind === "finding" && (DEEP_FINDING_KEYS as readonly string[]).includes(step.messageKey) ? [step.messageKey as DeepFindingKey] : []));

export const DoneSummary = ({ searchId, analyses, budget }: { searchId: string; analyses: DeepAnalysis[]; budget: DeepBudget }) => {
  const t = useTranslations("deepSearch");
  const seconds = analyses.reduce((total, row) => total + row.browserSeconds, 0);
  const stopped = analyses.some((row) => row.status === "canceled");

  return (
    <section aria-labelledby="bilan" className="grid gap-5 rounded-xl border bg-card px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="bilan" className="font-display text-xl font-semibold text-balance">
          {stopped ? t("done.titleStopped") : t("done.title")}
        </h2>
        <Badge variant={stopped ? "run-canceled" : "run-completed"}>
          {stopped ? null : <CheckIcon aria-hidden />}
          {t(stopped ? "status.canceled" : "status.done")}
        </Badge>
      </div>
      <ul className="grid gap-3">
        {analyses.map((analysis) => {
          const found = findingsOf(analysis);
          const first = found[0];
          return (
            <li key={analysis.id} className="grid gap-3 rounded-lg border px-4 py-4 sm:grid-cols-[1fr_auto]">
              <div className="grid min-w-0 gap-2">
                <h3 className="truncate font-semibold">{analysis.companyName}</h3>
                <p className="text-sm text-pretty text-muted-foreground">
                  {notSaved(analysis)
                    ? // only a failed row gave its unit back; a stopped one keeps counting
                      t(analysis.status === "failed" ? "done.notSaved" : "done.notSavedKept")
                    : analysis.status === "failed"
                      ? t("done.givenBack")
                    : t("done.evidence", { count: found.length, first: first ? t(`findings.${first}`).toLowerCase() : "none" })}
                </p>
                {analysis.deepSignals.length ? (
                  <ul className="flex flex-wrap gap-2">
                    {[...new Set(analysis.deepSignals)].map((signal) => (
                      <li key={signal}>
                        <SignalBadge signal={signal} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                {analysis.scoreBefore !== null && analysis.status !== "failed" ? (
                  <span className="flex items-center gap-2">
                    <ScoreBadge score={analysis.scoreBefore} />
                    <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                    <ScoreBadge score={analysis.scoreAfter ?? analysis.scoreBefore} />
                  </span>
                ) : (
                  <span />
                )}
                <Button variant="outline" nativeButton={false} render={<Link href={leadPath(analysis.leadId)} />}>
                  {t("done.viewLead")}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <dl className="grid gap-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{t("done.browserUsed")}</dt>
          <dd className="tabular-nums">{t("done.browserValue", { minutes: Math.floor(seconds / 60), seconds: seconds % 60 })}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{t("done.today")}</dt>
          <dd className="tabular-nums">{t("done.usage", { used: budget.userToday, limit: budget.userCap })}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{t("done.month")}</dt>
          <dd className="tabular-nums">{t("done.usage", { used: budget.month, limit: budget.monthCap })}</dd>
        </div>
      </dl>
      <div>
        <Button nativeButton={false} render={<Link href={analysedLeadsPath(searchId)} />}>
          {t("done.viewLeads")}
          <ChevronRightIcon data-icon="inline-end" aria-hidden />
        </Button>
      </div>
    </section>
  );
};
