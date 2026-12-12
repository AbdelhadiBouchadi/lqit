"use client";

import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { AppWindowIcon, ArrowUpDownIcon, DownloadIcon, SearchIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Suspense, useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { DropdownMenuCheckboxItem, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NEED_SIGNAL_KEYS, type NeedSignalKey } from "@/modules/icps/constants";
import { getNeedSignal } from "@/modules/icps/lib/describe-icp-query";
import { useTRPC } from "@/trpc/client";

import {
  LEAD_SORT_LABEL_KEYS,
  LEAD_SORTS,
  LEAD_STATUS_LABEL_KEYS,
  LEAD_STATUSES,
  type LeadSort,
  type LeadStatus,
  MIN_SCORES,
  type MinScore,
  SEARCH_DEBOUNCE_MS,
} from "../constants";
import { useLeadsFilters } from "../hooks/use-leads-filters";
import { filtersOf, hasActiveFilters } from "../lib/filter-state";
import { ExportDialog } from "./export-dialog";
import { FilterChip } from "./filter-chip";
import { MobileFiltersDrawer } from "./mobile-filters-drawer";

const isSort = (value: unknown): value is LeadSort => LEAD_SORTS.includes(value as LeadSort);
const toggle = <T,>(values: readonly T[], value: T) => (values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);

// reads the prefetched page: suspends on the server and in the browser alike, so both render the same counts
const LeadsCount = () => {
  const t = useTranslations("leads.list");
  const trpc = useTRPC();
  const [{ page, ...filters }] = useLeadsFilters();
  const { data } = useSuspenseQuery(trpc.leads.getMany.queryOptions({ ...filters, page }));
  const tLeads = useTranslations("leads");
  const analysed = data.items.some((item) => item.analysedAt);
  return (
    <>
      {t("description", { total: data.allCount, fresh: data.newCount })}
      {analysed ? (
        <>
          {" "}
          {tLeads.rich("analysedNote", { icon: () => <AppWindowIcon aria-hidden className="inline size-4 align-[-3px] text-primary" /> })}
        </>
      ) : null}
    </>
  );
};

// a profile or search name in its chip; suspends on the prefetch so the server and the browser agree
const OptionName = ({ kind, id, label }: { kind: "icps" | "searches"; id: string; label: string }) => {
  const format = useFormatter();
  const t = useTranslations("leads.filters");
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.leads.getFilterOptions.queryOptions());
  const search = kind === "searches" ? data.searches.find((item) => item.id === id) : undefined;
  const name =
    kind === "icps"
      ? data.icps.find((icp) => icp.id === id)?.name
      : search && t("searchOption", { name: search.name, date: format.dateTime(search.createdAt, { day: "numeric", month: "short" }) });
  return <>{name ? t("active", { label, values: name }) : label}</>;
};

export const SearchInput = () => {
  const t = useTranslations("leads.filters");
  const [filters, setFilters] = useLeadsFilters();
  const [draft, setDraft] = useState(filters.search);
  const [committed, setCommitted] = useState(filters.search);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sent = useRef(filters.search);

  // the url changed elsewhere («Réinitialiser», back button): the box follows it
  if (filters.search !== committed) {
    setCommitted(filters.search);
    setDraft(filters.search);
  }

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // an outside change wins over a commit still waiting, or «Réinitialiser» would be undone a moment later;
  // the url catching up with our own last commit is not one
  useEffect(() => {
    if (filters.search !== sent.current && timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    sent.current = filters.search;
  }, [filters.search]);

  return (
    <InputGroup className="h-8 w-full md:w-64">
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        value={draft}
        aria-label={t("searchLabel")}
        placeholder={t("search")}
        maxLength={120}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            timer.current = null;
            sent.current = next.trim();
            setCommitted(next.trim());
            void setFilters({ search: next.trim() || null, page: null });
          }, SEARCH_DEBOUNCE_MS);
        }}
      />
    </InputGroup>
  );
};

export const SortSelect = ({ className }: { className?: string }) => {
  const t = useTranslations();
  const [filters, setFilters] = useLeadsFilters();
  const items = LEAD_SORTS.map((sort) => ({ value: sort, label: t("leads.sort.label", { sort: t(LEAD_SORT_LABEL_KEYS[sort]) }) }));
  return (
    <Select
      items={items}
      value={filters.sort}
      onValueChange={(next) => {
        if (isSort(next)) void setFilters({ sort: next, page: null });
      }}
    >
      <SelectTrigger aria-label={t("leads.sort.aria")} className={className}>
        <ArrowUpDownIcon aria-hidden />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

const FiltersBar = () => {
  const t = useTranslations();
  const format = useFormatter();
  const trpc = useTRPC();
  const [filters, setFilters] = useLeadsFilters();
  // the menus open on a click, after hydration: a plain query is enough for their options
  const { data: options } = useQuery(trpc.leads.getFilterOptions.queryOptions());
  const signalLabel = (kind: NeedSignalKey) => {
    const signal = getNeedSignal(kind);
    return signal ? t(signal.labelKey) : kind;
  };
  const listOf = (labels: string[]) => labels.join(", ");

  return (
    <div className="hidden flex-wrap items-center gap-2 md:flex">
      <FilterChip
        label={t("leads.filters.score")}
        activeText={filters.minScore ? t("leads.filters.scoreActive", { min: filters.minScore }) : null}
        onClear={() => void setFilters({ minScore: null, page: null })}
      >
        <DropdownMenuRadioGroup
          value={String(filters.minScore)}
          onValueChange={(next) => {
            const min = Number(next) as MinScore;
            if (MIN_SCORES.includes(min)) void setFilters({ minScore: min || null, page: null });
          }}
        >
          {MIN_SCORES.map((min) => (
            <DropdownMenuRadioItem key={min} value={String(min)}>
              {min ? t("leads.filters.minScoreOption", { min }) : t("leads.filters.minScoreAll")}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </FilterChip>

      <FilterChip
        label={t("leads.filters.signal")}
        activeText={
          filters.signals.length
            ? t("leads.filters.active", { label: t("leads.filters.signal"), values: listOf(filters.signals.map(signalLabel)) })
            : null
        }
        onClear={() => void setFilters({ signals: null, page: null })}
      >
        {NEED_SIGNAL_KEYS.map((kind) => (
          <DropdownMenuCheckboxItem
            key={kind}
            checked={filters.signals.includes(kind)}
            closeOnClick={false}
            onCheckedChange={() => void setFilters({ signals: toggle(filters.signals, kind), page: null })}
          >
            {signalLabel(kind)}
          </DropdownMenuCheckboxItem>
        ))}
      </FilterChip>

      <FilterChip
        label={t("leads.filters.status")}
        activeText={
          filters.statuses.length
            ? t("leads.filters.active", {
                label: t("leads.filters.status"),
                values: listOf(filters.statuses.map((status) => t(LEAD_STATUS_LABEL_KEYS[status]))),
              })
            : null
        }
        onClear={() => void setFilters({ statuses: null, page: null })}
      >
        {LEAD_STATUSES.map((status: LeadStatus) => (
          <DropdownMenuCheckboxItem
            key={status}
            checked={filters.statuses.includes(status)}
            closeOnClick={false}
            onCheckedChange={() => void setFilters({ statuses: toggle(filters.statuses, status), page: null })}
          >
            {t(LEAD_STATUS_LABEL_KEYS[status])}
          </DropdownMenuCheckboxItem>
        ))}
      </FilterChip>

      <FilterChip
        label={t("leads.filters.icp")}
        activeText={
          filters.icpId ? (
            <>
              <Suspense fallback={t("leads.filters.icp")}>
                <OptionName kind="icps" id={filters.icpId} label={t("leads.filters.icp")} />
              </Suspense>
            </>
          ) : null
        }
        onClear={() => void setFilters({ icpId: null, page: null })}
      >
        {options && options.icps.length === 0 ? (
          <p className="px-2 py-1.5 text-[13px] text-muted-foreground">{t("leads.filters.noIcps")}</p>
        ) : (
          <DropdownMenuRadioGroup value={filters.icpId ?? ""} onValueChange={(next) => void setFilters({ icpId: String(next) || null, page: null })}>
            {options?.icps.map((icp) => (
              <DropdownMenuRadioItem key={icp.id} value={icp.id}>
                {icp.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        )}
      </FilterChip>

      <FilterChip
        label={t("leads.filters.searchFilter")}
        activeText={
          filters.searchId ? (
            <>
              <Suspense fallback={t("leads.filters.searchFilter")}>
                <OptionName kind="searches" id={filters.searchId} label={t("leads.filters.searchFilter")} />
              </Suspense>
            </>
          ) : null
        }
        onClear={() => void setFilters({ searchId: null, page: null })}
      >
        {options && options.searches.length === 0 ? (
          <p className="px-2 py-1.5 text-[13px] text-muted-foreground">{t("leads.filters.noSearches")}</p>
        ) : (
          <DropdownMenuRadioGroup
            value={filters.searchId ?? ""}
            onValueChange={(next) => void setFilters({ searchId: String(next) || null, page: null })}
          >
            {options?.searches.map((search) => (
              <DropdownMenuRadioItem key={search.id} value={search.id}>
                {t("leads.filters.searchOption", {
                  name: search.name,
                  date: format.dateTime(search.createdAt, { day: "numeric", month: "short" }),
                })}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        )}
      </FilterChip>

      {hasActiveFilters(filtersOf(filters)) ? (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() =>
            void setFilters({ search: null, minScore: null, signals: null, statuses: null, icpId: null, source: null, searchId: null, page: null })
          }
        >
          {t("leads.filters.reset")}
        </Button>
      ) : null}
    </div>
  );
};

// inside the page's HydrationBoundary, outside the view's Suspense: typing never unmounts the search box
export const LeadsListHeader = () => {
  const t = useTranslations("leads.list");
  const [exportOpen, setExportOpen] = useState(false);
  const [filters] = useLeadsFilters();

  return (
    <div className="grid gap-4">
      <PageHeader
        title={t("title")}
        description={
          <Suspense fallback={null}>
            <LeadsCount />
          </Suspense>
        }
        actions={
          <Button variant="outline" onClick={() => setExportOpen(true)} className="max-md:hidden">
            <DownloadIcon data-icon="inline-start" aria-hidden />
            {t("export")}
          </Button>
        }
      />
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:flex-1">
          <SearchInput />
          <MobileFiltersDrawer />
          <FiltersBar />
        </div>
        <SortSelect className="h-8 max-md:hidden md:ml-auto" />
      </div>
      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} target={{ mode: "filters", ...filtersOf(filters) }} />
    </div>
  );
};
