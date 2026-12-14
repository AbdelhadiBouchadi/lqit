"use client";

import { useQuery } from "@tanstack/react-query";
import { AppWindowIcon, CircleAlertIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DEEP_FINDING_KEYS, type DeepFindingKey } from "@/modules/deep-search/constants";
import { useTRPC } from "@/trpc/client";

import { signalPointsState } from "../lib/signal-grade";
import type { LeadEvidenceItem, LeadGetOne } from "../types";
import { ExternalLink } from "./external-link";

const isFinding = (key: string | null): key is DeepFindingKey => !!key && (DEEP_FINDING_KEYS as readonly string[]).includes(key);
const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "");

// the image is asked for only once the card shows a thumbnail: getOne never carries it
const Screenshot = ({ evidence }: { evidence: LeadEvidenceItem }) => {
  const t = useTranslations("leads.deep.screenshot");
  const trpc = useTRPC();
  const [open, setOpen] = useState(false);
  const { data: src, isPending } = useQuery({ ...trpc.leads.getEvidenceScreenshot.queryOptions({ id: evidence.id }), staleTime: Infinity });
  const alt = t("alt", { url: shortUrl(evidence.url) });
  if (isPending) return <Skeleton className="aspect-[8/5] w-full rounded-md sm:w-56" aria-label={t("loading")} />;
  if (!src) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        className="overflow-hidden rounded-md border bg-muted outline-none hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 sm:w-56"
      >
        <span className="block truncate border-b bg-muted px-2 py-1 text-left text-[11px] text-muted-foreground">{shortUrl(evidence.url)}</span>
        {/* a data url read from our own database: next/image has nothing to optimise here */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="block aspect-[8/5] w-full object-cover object-top" />
      </button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={t("title")}
        description={shortUrl(evidence.url)}
        className="sm:max-w-4xl"
        footer={
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("close")}
          </Button>
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="w-full rounded-md border" />
      </ResponsiveDialog>
    </>
  );
};

// what the agent found in the live browser: the finding, the quote checked against the page, and its screenshot
export const DeepEvidenceCards = ({ lead }: { lead: LeadGetOne }) => {
  const t = useTranslations();
  const format = useFormatter();
  const items = lead.evidence.filter((item) => item.deepAnalysisId && isFinding(item.findingKey));
  return items.map((item) => {
    const key = item.findingKey as DeepFindingKey;
    const signal = item.signalId ? lead.signals.find((row) => row.id === item.signalId) : undefined;
    const state = signal ? signalPointsState(signal, lead.signals) : null;
    return (
      <Card key={item.id} size="sm">
        <CardHeader className="flex flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <CircleAlertIcon aria-hidden className="size-4 shrink-0 text-primary" />
            <span className="truncate">{t(`deepSearch.findings.${key}`)}</span>
          </CardTitle>
          <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <AppWindowIcon aria-hidden className="size-3.5" />
            {t("leads.evidence.sourceAt", {
              source: t("leads.evidence.sources.deep_search"),
              date: format.dateTime(item.fetchedAt, { hour: "2-digit", minute: "2-digit" }),
            })}
          </span>
          {state?.kind === "points" ? (
            <span className="rounded-sm bg-primary/10 px-1.5 py-0.5 font-mono text-[13px] font-medium text-primary tabular-nums">
              {t("leads.evidence.points", { points: state.points })}
            </span>
          ) : state ? (
            <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{t(`leads.evidence.${state.kind}`)}</span>
          ) : null}
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <div className="grid gap-1.5">
            <blockquote className="border-l-2 border-primary pl-3 text-sm leading-relaxed text-pretty">{item.excerpt}</blockquote>
            <ExternalLink href={lead.fictitious ? null : item.url} icon className="max-w-80 text-[13px] text-muted-foreground">
              {shortUrl(item.url)}
            </ExternalLink>
          </div>
          {item.hasScreenshot ? <Screenshot evidence={item} /> : null}
        </CardContent>
      </Card>
    );
  });
};
