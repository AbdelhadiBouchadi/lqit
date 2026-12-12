"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { NEED_SIGNAL_KEYS, type NeedSignalKey } from "@/modules/icps/constants";
import { getNeedSignal } from "@/modules/icps/lib/describe-icp-query";
import { useTRPC } from "@/trpc/client";

import { LEAD_STATUS_LABEL_KEYS, LEAD_STATUSES, type LeadStatus, MIN_SCORES, type MinScore } from "../constants";
import { useLeadsFilters } from "../hooks/use-leads-filters";
import { filtersOf } from "../lib/filter-state";
import type { LeadFilters } from "../schemas";

const ALL_ICPS = "__all";

const activeCount = (filters: LeadFilters) =>
  [
    filters.minScore > 0,
    filters.statuses.length > 0,
    filters.signals.length > 0,
    filters.icpId !== null,
    filters.source !== null,
    filters.searchId !== null,
  ].filter(Boolean).length;

// the one place filters live in component state: a draft, applied to the url on «Voir N leads»
export const MobileFiltersDrawer = () => {
  const t = useTranslations();
  const trpc = useTRPC();
  const id = useId();
  const [filters, setFilters] = useLeadsFilters();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<LeadFilters>(() => filtersOf(filters));
  const count = activeCount(filtersOf(filters));

  const { data: options } = useQuery({ ...trpc.leads.getFilterOptions.queryOptions(), enabled: open });
  const { data: preview } = useQuery({
    ...trpc.leads.getMany.queryOptions({ ...draft, page: 1 }),
    enabled: open,
    placeholderData: keepPreviousData,
  });

  const signalLabel = (kind: NeedSignalKey) => {
    const signal = getNeedSignal(kind);
    return signal ? t(signal.labelKey) : kind;
  };
  const icpItems = [{ value: ALL_ICPS, label: t("leads.filters.mobile.allIcps") }, ...(options?.icps ?? []).map((icp) => ({ value: icp.id, label: icp.name }))];

  const apply = () => {
    void setFilters({
      minScore: draft.minScore || null,
      statuses: draft.statuses.length ? draft.statuses : null,
      signals: draft.signals.length ? draft.signals : null,
      icpId: draft.icpId,
      source: draft.source,
      searchId: draft.searchId,
      page: null,
    });
    setOpen(false);
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(filtersOf(filters));
        setOpen(next);
      }}
      showSwipeHandle
    >
      <Button variant="outline" className="h-8 md:hidden" onClick={() => {
        setDraft(filtersOf(filters));
        setOpen(true);
      }}>
        <FilterIcon data-icon="inline-start" aria-hidden />
        {t("leads.filters.mobile.trigger")}
        {count > 0 ? (
          <Badge variant="secondary" className="font-mono tabular-nums">
            {count}
          </Badge>
        ) : null}
      </Button>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{t("leads.filters.mobile.title")}</DrawerTitle>
        </DrawerHeader>
        <div className="grid gap-5 overflow-y-auto px-4 pb-2">
          <section className="grid gap-2">
            <h3 id={`${id}-score`} className="text-sm font-medium">
              {t("leads.filters.mobile.minScore")}
            </h3>
            <ToggleGroup
              aria-labelledby={`${id}-score`}
              variant="outline"
              className="w-full"
              value={[String(draft.minScore)]}
              onValueChange={(next) => {
                const min = Number(next[0]) as MinScore;
                if (next.length > 0 && MIN_SCORES.includes(min)) setDraft({ ...draft, minScore: min });
              }}
            >
              {MIN_SCORES.map((min) => (
                <ToggleGroupItem key={min} value={String(min)} className="flex-1">
                  {min ? min : t("leads.filters.minScoreAll")}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>

          <section className="grid gap-2">
            <h3 id={`${id}-status`} className="text-sm font-medium">
              {t("leads.filters.mobile.status")}
            </h3>
            <ToggleGroup
              aria-labelledby={`${id}-status`}
              variant="outline"
              multiple
              className="flex-wrap justify-start"
              value={draft.statuses}
              onValueChange={(next) => setDraft({ ...draft, statuses: LEAD_STATUSES.filter((status) => next.includes(status)) })}
            >
              {LEAD_STATUSES.map((status: LeadStatus) => (
                <ToggleGroupItem key={status} value={status}>
                  {t(LEAD_STATUS_LABEL_KEYS[status])}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>

          <section className="grid gap-2">
            <h3 id={`${id}-signal`} className="text-sm font-medium">
              {t("leads.filters.mobile.signal")}
            </h3>
            <ToggleGroup
              aria-labelledby={`${id}-signal`}
              variant="outline"
              multiple
              className="flex-wrap justify-start"
              value={draft.signals}
              onValueChange={(next) => setDraft({ ...draft, signals: NEED_SIGNAL_KEYS.filter((kind) => next.includes(kind)) })}
            >
              {NEED_SIGNAL_KEYS.map((kind) => (
                <ToggleGroupItem key={kind} value={kind}>
                  {signalLabel(kind)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>

          <section className="grid gap-2">
            <h3 id={`${id}-icp`} className="text-sm font-medium">
              {t("leads.filters.mobile.icp")}
            </h3>
            <Select
              items={icpItems}
              value={draft.icpId ?? ALL_ICPS}
              onValueChange={(next) => setDraft({ ...draft, icpId: next && next !== ALL_ICPS ? String(next) : null })}
            >
              <SelectTrigger aria-labelledby={`${id}-icp`} className="h-10 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {icpItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </section>
        </div>
        <DrawerFooter className="grid grid-cols-[auto_1fr] gap-2">
          <Button variant="outline" onClick={() => setDraft({ ...draft, minScore: 0, statuses: [], signals: [], icpId: null, source: null, searchId: null })}>
            {t("leads.filters.mobile.reset")}
          </Button>
          <Button onClick={apply}>{t("leads.filters.mobile.apply", { count: preview?.total ?? 0 })}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
};
