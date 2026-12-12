"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { CrumbBoundary } from "@/components/shared/crumb-boundary";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";

import { leadPath } from "../constants";
import { useLeadsFilters } from "../hooks/use-leads-filters";
import { filtersOf } from "../lib/filter-state";
import { serializeLeadsFilters } from "../params";

const Neighbors = ({ leadId }: { leadId: string }) => {
  const t = useTranslations("leads.detail");
  const trpc = useTRPC();
  const [urlFilters] = useLeadsFilters();
  const filters = filtersOf(urlFilters);
  const { data } = useSuspenseQuery(trpc.leads.getNeighbors.queryOptions({ ...filters, id: leadId }));
  const query = serializeLeadsFilters(filters);
  // the lead left the filter (status changed, say): no position, and the arrows have nowhere to go
  if (data.position === null) return null;

  return (
    <div className="flex shrink-0 items-center gap-2">
      <span className="text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">
        {t("position", { position: data.position, total: data.total })}
      </span>
      {data.prevId ? (
        <Button variant="outline" size="icon-sm" aria-label={t("previous")} nativeButton={false} render={<Link href={leadPath(data.prevId, query)} />}>
          <ChevronLeftIcon aria-hidden />
        </Button>
      ) : (
        <Button variant="outline" size="icon-sm" aria-label={t("previous")} disabled>
          <ChevronLeftIcon aria-hidden />
        </Button>
      )}
      {data.nextId ? (
        <Button variant="outline" size="icon-sm" aria-label={t("next")} nativeButton={false} render={<Link href={leadPath(data.nextId, query)} />}>
          <ChevronRightIcon aria-hidden />
        </Button>
      ) : (
        <Button variant="outline" size="icon-sm" aria-label={t("next")} disabled>
          <ChevronRightIcon aria-hidden />
        </Button>
      )}
    </div>
  );
};

// «1 sur 26 ‹ ›» in the header, walking the table's order with the filters the url carries
export const LeadNeighbors = ({ leadId }: { leadId: string }) => (
  <Suspense fallback={null}>
    <CrumbBoundary>
      <Neighbors leadId={leadId} />
    </CrumbBoundary>
  </Suspense>
);
