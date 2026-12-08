"use client";

import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

import { useIcpLabels } from "../hooks/use-icp-labels";
import type { IcpSuggestionItem } from "../types";
import { IcpChips } from "./icp-chips";

interface Props {
  suggestion: IcpSuggestionItem;
  onAdd: () => void;
  onDismiss: () => void;
  isAdding: boolean;
  isDismissing: boolean;
  disabled: boolean;
}

const DASHED = "rounded-xl border border-dashed bg-card p-5";

export const SuggestionCard = ({ suggestion, onAdd, onDismiss, isAdding, isDismissing, disabled }: Props) => {
  const t = useTranslations("icps.suggestions");
  const labels = useIcpLabels();

  return (
    <article className={`${DASHED} grid content-start gap-3`} aria-labelledby={`suggestion-${suggestion.id}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 max-sm:grid-cols-1">
        <h3 id={`suggestion-${suggestion.id}`} className="min-w-0 pt-1 text-[15px] font-semibold text-balance">
          {suggestion.name}
        </h3>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="ghost"
            onClick={onDismiss}
            disabled={disabled}
            aria-label={t("ignoreLabel", { name: suggestion.name })}
          >
            {isDismissing ? <Spinner aria-hidden /> : null}
            {t("ignore")}
          </Button>
          <Button variant="outline" onClick={onAdd} disabled={disabled} aria-label={t("addLabel", { name: suggestion.name })}>
            {isAdding ? <Spinner aria-hidden /> : <PlusIcon data-icon="inline-start" aria-hidden />}
            {t("add")}
          </Button>
        </div>
      </div>
      {suggestion.rationale ? <p className="text-sm text-pretty text-muted-foreground">{suggestion.rationale}</p> : null}
      <IcpChips items={[...suggestion.sectors.map(labels.sector), labels.zone(suggestion.cities, suggestion.radiusKm)]} />
    </article>
  );
};

export const SuggestionCardSkeleton = () => (
  <div aria-hidden className={`${DASHED} grid gap-3`}>
    <div className="flex items-center justify-between gap-4">
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-8 w-36" />
    </div>
    <Skeleton className="h-4 w-4/5" />
    <div className="flex gap-1.5">
      <Skeleton className="h-[22px] w-28" />
      <Skeleton className="h-[22px] w-32" />
    </div>
  </div>
);
