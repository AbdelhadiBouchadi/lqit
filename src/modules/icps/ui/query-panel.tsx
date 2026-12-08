"use client";

import { CheckIcon, ChevronDownIcon, CircleAlertIcon, SparklesIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { type Control, useWatch } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

import { useIcpLabels } from "../hooks/use-icp-labels";
import { describeIcpQuery, type IcpQueryLine } from "../lib/describe-icp-query";
import type { IcpFormInput } from "../schemas";

interface Props {
  control: Control<IcpFormInput>;
  // on mobile the panel sits above the form footer, folded to its first line
  collapsible?: boolean;
  className?: string;
}

const Tag = ({ children }: { children: ReactNode }) => <strong className="font-semibold">{children}</strong>;

const useLineText = () => {
  const t = useTranslations("icps.query");
  const format = useFormatter();
  const labels = useIcpLabels();

  return (line: IcpQueryLine): { text: ReactNode; muted: boolean } => {
    switch (line.kind) {
      case "sectors":
        if (line.tags.length === 0) return { text: t("sectorsEmpty"), muted: true };
        return {
          text: t.rich("sectors", {
            tags: () => format.list(line.tags.map((tag) => <Tag key={tag}>{tag}</Tag>), "or"),
          }),
          muted: false,
        };
      case "signals":
        return {
          text: t.rich("signals", {
            tags: () =>
              format.list(
                line.signals.map((signal) => (
                  <span key={signal.key}>{format.list(signal.tags.map((tag) => <Tag key={tag}>{tag}</Tag>), "or")}</span>
                )),
                "and",
              ),
          }),
          muted: false,
        };
      case "area":
        if (line.cities.length === 0) return { text: t("areaEmpty"), muted: true };
        return {
          text: t.rich("area", {
            radius: line.radiusKm,
            cities: labels.cities(line.cities),
            b: (chunks) => <Tag>{chunks}</Tag>,
          }),
          muted: false,
        };
    }
  };
};

export const QueryPanel = ({ control, collapsible = false, className }: Props) => {
  const t = useTranslations("icps.query");
  const [sectors, cities, radiusKm, signals] = useWatch({ control, name: ["sectors", "cities", "radiusKm", "signals"] });
  const lineText = useLineText();
  const lines = describeIcpQuery({ sectors, cities, radiusKm, signals }).map((line) => ({
    kind: line.kind,
    ...lineText(line),
  }));

  const list = (
    <ul className="grid gap-2.5" aria-live="polite">
      {lines.map((line) => (
        <li key={line.kind} className={cn("grid grid-cols-[auto_1fr] gap-2.5 text-sm", line.muted && "text-muted-foreground")}>
          <CheckIcon aria-hidden className={cn("mt-0.5 size-4", line.muted && "opacity-40")} />
          <span className="text-pretty">{line.text}</span>
        </li>
      ))}
    </ul>
  );

  const notes = (
    <>
      <Alert variant="warning">
        <CircleAlertIcon aria-hidden />
        <AlertDescription>{t("warning")}</AlertDescription>
      </Alert>
      <Alert variant="info">
        <SparklesIcon aria-hidden />
        <AlertDescription>{t("note")}</AlertDescription>
      </Alert>
    </>
  );

  if (collapsible) {
    const first = lines[0];
    return (
      <details className={cn("group rounded-xl border bg-card", className)}>
        <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="grid gap-1">
            <span className="text-sm font-semibold">{t("title")}</span>
            {first ? <span className="text-[13px] text-pretty text-muted-foreground">{first.text}</span> : null}
          </span>
          <ChevronDownIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid gap-4 border-t px-4 py-4">
          {list}
          {notes}
        </div>
      </details>
    );
  }

  return (
    <aside aria-labelledby="ce-que-lqit-cherche" className={cn("rounded-xl border bg-card", className)}>
      <h2 id="ce-que-lqit-cherche" className="border-b px-5 py-4 text-sm font-semibold">
        {t("title")}
      </h2>
      <div className="grid gap-4 px-5 py-4">
        {list}
        {notes}
      </div>
    </aside>
  );
};
