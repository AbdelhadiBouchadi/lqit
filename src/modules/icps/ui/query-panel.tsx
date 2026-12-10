"use client";

import { CheckIcon, ChevronDownIcon, InfoIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { type Control, useWatch } from "react-hook-form";

import { SIGNAL_ICONS } from "@/components/shared/signal-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

import { FIT_POINTS, FIT_SCORE_MAX, NEED_SIGNALS } from "../constants";
import { useIcpLabels } from "../hooks/use-icp-labels";
import { describeIcpQuery, type IcpQueryLine, sameSearchArea } from "../lib/describe-icp-query";
import { maxNeedScore } from "../lib/need-score";
import type { IcpFormInput } from "../schemas";
import { SignalPoints } from "./signal-points";

interface SavedArea {
  sectors: IcpFormInput["sectors"];
  cities: IcpFormInput["cities"];
  radiusKm: number;
  placesAvailable: number;
}

interface Props {
  control: Control<IcpFormInput>;
  // the count was made for the saved profile; it hides while the form selects other places
  saved?: SavedArea;
  // on mobile the panels sit above the form footer, folded to their first line
  collapsible?: boolean;
  className?: string;
}

const Strong = ({ children }: { children: ReactNode }) => <strong className="font-semibold">{children}</strong>;

const Score = ({ value }: { value: number }) => (
  <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-sm font-semibold text-primary tabular-nums">{value}</span>
);

const CheckLine = ({ children, muted = false, points }: { children: ReactNode; muted?: boolean; points?: string }) => (
  <li className={cn("grid grid-cols-[auto_1fr_auto] gap-2.5 text-sm", muted && "text-muted-foreground")}>
    <CheckIcon aria-hidden className={cn("mt-0.5 size-4", muted && "opacity-40")} />
    <span className="text-pretty">{children}</span>
    {points ? <span className="font-mono tabular-nums">{points}</span> : <span />}
  </li>
);

const useFormState = (control: Control<IcpFormInput>) => {
  const [sectors, cities, radiusKm, targetSize, wantedSignals, excludes] = useWatch({
    control,
    name: ["sectors", "cities", "radiusKm", "targetSize", "wantedSignals", "excludes"],
  });
  return { sectors, cities, radiusKm, targetSize, wantedSignals, excludes };
};

// «Comment ce profil note un lead · sur 100»: follows every tick of the form
const ScoringBody = ({ control }: { control: Control<IcpFormInput> }) => {
  const t = useTranslations("icps.scoring");
  const tRoot = useTranslations();
  const format = useFormatter();
  const labels = useIcpLabels();
  const { sectors, cities, radiusKm, targetSize, wantedSignals, excludes } = useFormState(control);
  const need = maxNeedScore(wantedSignals);
  const notes = excludes?.trim();
  const points = (value: number) => tRoot("icps.points", { points: value });

  return (
    <div className="grid gap-4">
      <section className="grid gap-2.5" aria-labelledby="score-fit">
        <h3 id="score-fit" className="flex items-center justify-between text-sm font-semibold">
          {t("fit")} <Score value={FIT_SCORE_MAX} />
        </h3>
        <ul className="grid gap-2">
          <CheckLine muted points={points(FIT_POINTS.sector)}>
            {sectors.length ? t("fitSector", { sectors: format.list(sectors.map(labels.sector), "or") }) : t("fitSectorEmpty")}
          </CheckLine>
          <CheckLine muted points={points(FIT_POINTS.zone)}>
            {cities.length ? t("fitZone", { radius: radiusKm, cities: labels.cities(cities) }) : t("fitZoneEmpty")}
          </CheckLine>
          <CheckLine muted points={points(FIT_POINTS.listing)}>
            {t("fitListing")}
          </CheckLine>
          <CheckLine muted points={points(FIT_POINTS.size)}>
            {t("fitSize", { size: labels.targetSize(targetSize) })}
          </CheckLine>
          <CheckLine muted points={points(FIT_POINTS.notes)}>
            <span className="line-clamp-2">{notes ? t("fitNotes", { notes }) : t("fitNotesEmpty")}</span>
          </CheckLine>
        </ul>
      </section>
      <Separator />
      <section className="grid gap-2.5" aria-labelledby="score-need">
        <h3 id="score-need" className="flex items-center justify-between text-sm font-semibold">
          {t("need")} <Score value={need} />
        </h3>
        {wantedSignals.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("needEmpty")}</p>
        ) : (
          <ul className="grid gap-2" aria-live="polite">
            {NEED_SIGNALS.filter((signal) => wantedSignals.includes(signal.key)).map((signal) => {
              const Icon = SIGNAL_ICONS[signal.icon];
              return (
                <li key={signal.key} className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-2.5">
                    <Icon aria-hidden className="size-4" />
                    {tRoot(signal.labelKey)}
                  </span>
                  <span>
                    <SignalPoints points={signal.points} graded={signal.graded} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-[13px] text-pretty text-muted-foreground">{t("needHint")}</p>
      </section>
      <Alert variant="info">
        <InfoIcon aria-hidden />
        <AlertDescription>{t("note")}</AlertDescription>
      </Alert>
    </div>
  );
};

const useQueryLines = (control: Control<IcpFormInput>, saved?: SavedArea) => {
  const t = useTranslations("icps.query");
  const format = useFormatter();
  const labels = useIcpLabels();
  const { sectors, cities, radiusKm } = useFormState(control);
  const placesCount = saved && sameSearchArea(saved, { sectors, cities, radiusKm }) ? saved.placesAvailable : null;

  return describeIcpQuery({ sectors, cities, radiusKm, placesCount }).map((line: IcpQueryLine) => {
    switch (line.kind) {
      case "sectors":
        return line.sectors.length === 0
          ? { kind: line.kind, text: t("sectorsEmpty"), muted: true }
          : {
              kind: line.kind,
              text: t.rich("sectors", { sectors: format.list(line.sectors.map(labels.sector), "or"), b: (chunks) => <Strong>{chunks}</Strong> }),
              muted: false,
            };
      case "area":
        if (line.cities.length === 0) return { kind: line.kind, text: t("areaEmpty"), muted: true };
        return {
          kind: line.kind,
          text:
            line.placesCount === null
              ? t.rich("area", { radius: line.radiusKm, cities: labels.cities(line.cities), b: (chunks) => <Strong>{chunks}</Strong> })
              : t.rich("areaCount", {
                  radius: line.radiusKm,
                  cities: labels.cities(line.cities),
                  count: format.number(line.placesCount),
                  b: (chunks) => <Strong>{chunks}</Strong>,
                }),
          muted: false,
        };
      case "sites":
        return { kind: line.kind, text: t("sites"), muted: false };
    }
  });
};

const Panel = ({ id, title, aside, children, collapsible, summary, className }: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  collapsible: boolean;
  summary?: ReactNode;
  className?: string;
}) => {
  if (collapsible) {
    return (
      <details className={cn("group rounded-xl border bg-card", className)}>
        <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="grid gap-1">
            <span className="text-sm font-semibold">{title}</span>
            {summary ? <span className="text-[13px] text-pretty text-muted-foreground">{summary}</span> : null}
          </span>
          <ChevronDownIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t px-4 py-4">{children}</div>
      </details>
    );
  }
  return (
    <aside aria-labelledby={id} className={cn("rounded-xl border bg-card", className)}>
      <div className="flex items-baseline justify-between gap-3 border-b px-5 py-4">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {aside}
      </div>
      <div className="px-5 py-4">{children}</div>
    </aside>
  );
};

export const ScoringPanel = ({ control, collapsible = false, className }: Omit<Props, "saved">) => {
  const t = useTranslations("icps.scoring");
  const { wantedSignals } = useFormState(control);
  return (
    <Panel
      id={collapsible ? "notation-mobile" : "notation"}
      title={t("title")}
      aside={<span className="text-sm text-muted-foreground">{t("outOf")}</span>}
      collapsible={collapsible}
      summary={`${t("fit")} ${FIT_SCORE_MAX} · ${t("need")} ${maxNeedScore(wantedSignals)}`}
      className={className}
    >
      <ScoringBody control={control} />
    </Panel>
  );
};

export const QueryPanel = ({ control, saved, collapsible = false, className }: Props) => {
  const t = useTranslations("icps.query");
  const lines = useQueryLines(control, saved);
  return (
    <Panel
      id={collapsible ? "ce-que-lqit-cherche-mobile" : "ce-que-lqit-cherche"}
      title={t("title")}
      collapsible={collapsible}
      summary={lines[0]?.text}
      className={className}
    >
      <ul className="grid gap-2.5" aria-live="polite">
        {lines.map((line) => (
          <CheckLine key={line.kind} muted={line.muted}>
            {line.text}
          </CheckLine>
        ))}
      </ul>
    </Panel>
  );
};
