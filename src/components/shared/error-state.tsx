"use client";

import { CircleAlertIcon, RefreshCwIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

import { EmptyState } from "./empty-state";

interface Props {
  /** What failed, in the user's words («Impossible de charger les leads»). Defaults to a generic title. */
  title?: ReactNode;
  /** What to do next. Defaults to errors.generic. */
  description?: ReactNode;
  /** `resetErrorBoundary` from react-error-boundary: «Réessayer» refetches. Without it, no button. */
  onRetry?: () => void;
  className?: string;
}

/**
 * The one way to show a failed load (leads-error.png): the empty-state layout in the destructive tone, with «Réessayer».
 * A view's `ErrorBoundary` renders it as `fallbackRender={({ resetErrorBoundary }) => <ErrorState onRetry={…} />}`.
 */
export const ErrorState = ({ title, description, onRetry, className }: Props) => {
  const t = useTranslations();

  return (
    <EmptyState
      role="alert"
      tone="destructive"
      icon={CircleAlertIcon}
      title={title ?? t("common.states.errorTitle")}
      description={description ?? t("errors.generic")}
      action={
        onRetry ? (
          <Button variant="outline" onClick={onRetry}>
            <RefreshCwIcon data-icon="inline-start" aria-hidden />
            {t("common.actions.retry")}
          </Button>
        ) : null
      }
      className={className}
    />
  );
};
