"use client";

import { RefreshCwIcon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useErrorMessage } from "@/hooks/use-error-message";
import { cn } from "@/lib/utils";

import { useAcceptSuggestion, useDismissSuggestion } from "../hooks/use-icp-mutations";
import { useStartSuggest } from "../hooks/use-start-suggest";
import { useSuggestions } from "../hooks/use-suggestions";
import { SuggestButton } from "./suggest-button";
import { SuggestionCard, SuggestionCardSkeleton } from "./suggestion-card";

interface Props {
  // the list shows its own heading; onboarding has the page title instead
  showHeading?: boolean;
  // onboarding opens the new profile; the list stays where it is
  onAdded?: (id: string) => void;
  className?: string;
}

export const SuggestionsSection = ({ showHeading = true, onAdded, className }: Props) => {
  const t = useTranslations("icps.suggestions");
  const toMessage = useErrorMessage();
  const { data } = useSuggestions();
  const accept = useAcceptSuggestion();
  const dismiss = useDismissSuggestion();
  const { start, isPending: isStarting } = useStartSuggest();
  const [busyId, setBusyId] = useState<string | null>(null);

  const isRunning = data.status === "running" || isStarting;
  const isFailed = data.status === "failed" && !isStarting;
  if (!isRunning && !isFailed && data.items.length === 0) return null;

  const add = (id: string) => {
    setBusyId(id);
    accept.mutate(
      { id },
      {
        onSuccess: (row) => {
          toast.success(t("added"));
          onAdded?.(row.id);
        },
        onError: (error) => toast.error(toMessage(error)),
        onSettled: () => setBusyId(null),
      },
    );
  };

  const ignore = (id: string) => {
    setBusyId(id);
    dismiss.mutate({ id }, { onError: (error) => toast.error(toMessage(error)), onSettled: () => setBusyId(null) });
  };

  return (
    <section aria-labelledby={showHeading ? "suggestions-ia" : undefined} aria-busy={isRunning} className={cn("grid gap-4", className)}>
      {showHeading ? (
        <h2 id="suggestions-ia" className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] font-semibold">
          <SparklesIcon aria-hidden className="size-4 text-primary" />
          {t("title")}
          <span className="font-normal text-muted-foreground">{t("subtitle")}</span>
        </h2>
      ) : null}

      {isFailed ? (
        <Alert variant="warning">
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>{t("failedTitle")}</AlertTitle>
          <AlertDescription>{t("failedDescription")}</AlertDescription>
          <AlertAction>
            <SuggestButton size="sm" icon={RefreshCwIcon} remainingToday={data.remainingToday} isBusy={false} onClick={start}>
              {t("retry")}
            </SuggestButton>
          </AlertAction>
        </Alert>
      ) : null}

      {isRunning ? (
        <div className="grid gap-4 md:grid-cols-2">
          <p role="status" className="sr-only">
            {t("running")}
          </p>
          <SuggestionCardSkeleton />
          <SuggestionCardSkeleton />
        </div>
      ) : data.items.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((suggestion) => (
            <SuggestionCard
              key={suggestion.id}
              suggestion={suggestion}
              onAdd={() => add(suggestion.id)}
              onDismiss={() => ignore(suggestion.id)}
              isAdding={busyId === suggestion.id && accept.isPending}
              isDismissing={busyId === suggestion.id && dismiss.isPending}
              disabled={busyId !== null}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
};
