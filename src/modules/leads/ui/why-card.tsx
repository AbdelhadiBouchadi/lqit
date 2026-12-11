"use client";

import { CheckIcon, CircleHelpIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { SignalBadge } from "@/components/shared/signal-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { getScoreBand } from "@/lib/score-band";
import { FIT_POINTS } from "@/modules/icps/constants";

import type { FitCriterionResult } from "../schemas";
import type { LeadGetOne } from "../types";

const FIT_MAX = 40;
const NEED_MAX = 60;

const VERDICT_ICONS = {
  match: { Icon: CheckIcon, className: "text-success" },
  partial: { Icon: CircleHelpIcon, className: "text-warning" },
  unknown: { Icon: CircleHelpIcon, className: "text-muted-foreground" },
  no_match: { Icon: XIcon, className: "text-destructive" },
} as const;

const SCORE_CLASS = { high: "text-primary", medium: "text-accent-foreground", low: "text-muted-foreground" } as const;

const pointsOf = (criterion: FitCriterionResult) => {
  const points = criterion.params?.points;
  return typeof points === "number" ? points : null;
};

const useCriterionText = () => {
  const t = useTranslations("leads.why.criteria");
  return (criterion: FitCriterionResult) => {
    const params = criterion.params ?? {};
    switch (criterion.key) {
      case "sector":
        return t("sector", { match: String(params.match ?? "primary") });
      case "zone":
        return typeof params.km === "number" ? t("zone", { km: params.km }) : t("zoneUnknown");
      case "listing": {
        const parts = (["phone", "email", "address"] as const).filter((part) => Number(params[part]) === 1).map((part) => t(`listingParts.${part}`));
        return parts.length ? t("listing", { parts: parts.join(", ") }) : t("listingNone");
      }
      case "size":
        return t("size", { verdict: criterion.verdict });
      case "notes":
        return t("notes", { verdict: criterion.verdict });
    }
  };
};

const Half = ({ label, value, max, children }: { label: string; value: number; max: number; children: React.ReactNode }) => {
  const t = useTranslations("leads.why");
  return (
    <div className="grid content-start gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{label}</span>
        <span className="font-mono text-sm font-medium tabular-nums">{t("total", { points: value, max })}</span>
      </div>
      {/* the figures sit right above: the bar repeats them for the eye only */}
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      </div>
      {children}
    </div>
  );
};

export const WhyCard = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations("leads.why");
  const criterionText = useCriterionText();

  return (
    <Card>
      <CardHeader className="flex flex-row items-baseline justify-between gap-3 border-b">
        <CardTitle>{t("title")}</CardTitle>
        <span className="text-[13px] text-muted-foreground max-sm:hidden">{t("subtitle")}</span>
      </CardHeader>
      <CardContent className="grid gap-5 sm:grid-cols-[auto_1fr]">
        <div className="grid content-start justify-items-start gap-1 max-sm:hidden">
          <span className={cn("font-mono text-[64px] leading-none font-medium tracking-[-0.04em]", SCORE_CLASS[getScoreBand(lead.score)])}>
            {lead.score}
          </span>
          <span className="text-[13px] text-muted-foreground">{t("outOf")}</span>
        </div>
        <div className="grid gap-5">
          {lead.scoreReason ? <p className="leading-relaxed">{lead.scoreReason}</p> : null}
          <div className="grid gap-6 md:grid-cols-2">
            <Half label={t("fit")} value={lead.fitScore} max={FIT_MAX}>
              <ul className="grid gap-1.5 text-[13px]">
                {lead.fitCriteria.map((criterion) => {
                  const { Icon, className } = VERDICT_ICONS[criterion.verdict];
                  const points = pointsOf(criterion);
                  return (
                    <li key={criterion.key} className="flex items-start gap-2">
                      <Icon aria-label={t(`verdict.${criterion.verdict}`)} className={cn("mt-0.5 size-3.5 shrink-0", className)} />
                      <span className="flex-1 text-muted-foreground">{criterionText(criterion)}</span>
                      {points === null ? null : (
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {t("total", { points, max: FIT_POINTS[criterion.key] })}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Half>
            <Half label={t("need")} value={lead.needScore} max={NEED_MAX}>
              {lead.signals.length ? (
                <span className="flex flex-wrap gap-1.5">
                  {lead.signals.map((signal) => (
                    <SignalBadge key={signal.id} signal={signal.kind} />
                  ))}
                </span>
              ) : (
                <p className="text-[13px] text-muted-foreground">{t("needEmpty")}</p>
              )}
            </Half>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
