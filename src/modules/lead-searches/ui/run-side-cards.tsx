"use client";

import { useFormatter, useTranslations } from "next-intl";

import { FoundMarker } from "@/components/shared/found-marker";
import { ScoreBadge } from "@/components/shared/score-badge";
import { SignalBadge } from "@/components/shared/signal-badge";
import { Stat } from "@/components/shared/stat";
import { placeLabel } from "@/lib/morocco-cities";

import { providerName } from "../constants";
import { releaseDate } from "../lib/release-date";
import type { FoundLead } from "../schemas";

const Card = ({ id, title, aside, children }: { id: string; title: string; aside?: string; children: React.ReactNode }) => (
  <section aria-labelledby={id} className="rounded-xl border bg-card">
    <div className="flex items-baseline justify-between gap-3 border-b px-5 py-4">
      <h2 id={id} className="text-sm font-semibold">
        {title}
      </h2>
      {aside ? <span className="text-sm text-muted-foreground">{aside}</span> : null}
    </div>
    <div className="px-5 py-4">{children}</div>
  </section>
);

interface UsageProps {
  aiRequests: number;
  aiRequestBudget: number;
  pagesFetched: number;
  sitesChecked: number;
  providers: readonly string[];
  release: string | null;
}

export const UsageCard = ({ aiRequests, aiRequestBudget, pagesFetched, sitesChecked, providers, release }: UsageProps) => {
  const t = useTranslations("searches.run");
  const format = useFormatter();
  const released = releaseDate(release);
  return (
    <Card id="consommation" title={t("usage")} aside={t("usageSub")}>
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-4">
          <Stat value={aiRequests} label={t("usageAiLabel", { budget: aiRequestBudget })} />
          <Stat value={pagesFetched} label={t("usagePages")} />
          <Stat value={sitesChecked} label={t("usageSites")} />
        </div>
        <dl className="grid gap-2 border-t pt-4 text-sm">
          {released ? (
            <div className="text-muted-foreground">
              {t("release", { date: format.dateTime(released, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) })}
            </div>
          ) : null}
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("usageModel")}</dt>
            <dd className="text-right">
              {providers.length ? format.list(providers.map(providerName), "and") : t("usageModelNone")}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("usageCost")}</dt>
            <dd>{t("usageCostValue")}</dd>
          </div>
        </dl>
      </div>
    </Card>
  );
};

export const FoundCard = ({ found, total, reading }: { found: readonly FoundLead[]; total: number; reading: boolean }) => {
  const t = useTranslations("searches.run");
  const tRoot = useTranslations();
  const place = (lead: FoundLead) => {
    const label = placeLabel(lead);
    if (!label) return "";
    return label.kind === "city" ? tRoot(label.labelKey) : label.text;
  };
  return (
    <Card id="trouves" title={t("found")} aside={t("messages.score", { scored: total })}>
      {found.length === 0 && !reading ? (
        <p className="text-sm text-muted-foreground">{t("foundEmpty")}</p>
      ) : (
        <ul className="grid divide-y" aria-live="polite">
          {found.map((lead, index) => (
            <li key={`${lead.name}-${index}`} className="flex items-center gap-3 py-2.5 first:pt-0">
              <span className="flex w-2 justify-center">{lead.isNew ? <FoundMarker className="size-2" /> : null}</span>
              <span className="grid min-w-0 flex-1">
                <span className="truncate font-medium">{lead.name}</span>
                <span className="truncate text-[13px] text-muted-foreground">
                  {[place(lead), lead.isNew ? "" : t("known")].filter(Boolean).join(" · ")}
                </span>
              </span>
              {lead.topSignal ? <SignalBadge signal={lead.topSignal} className="hidden sm:inline-flex" /> : null}
              <ScoreBadge score={lead.score} />
            </li>
          ))}
          {reading ? (
            <li className="flex items-center justify-between py-2.5 text-sm text-muted-foreground">
              <span className="pl-5">…</span>
              <span>{t("foundReading")}</span>
            </li>
          ) : null}
        </ul>
      )}
    </Card>
  );
};
