"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { useTRPC } from "@/trpc/client";

/**
 * Plumbing proof, moved from the 00-foundation home view: the page prefetched `health.check` on the server, so this
 * useSuspenseQuery reads the hydrated cache and makes no /api/trpc request on first paint. `at` is a Date here only
 * because superjson runs on both ends.
 */
const HealthCheck = () => {
  const t = useTranslations("system.health");
  const format = useFormatter();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.health.check.queryOptions());

  return (
    <p data-testid="server-time" className="text-sm tabular-nums">
      {t("serverTime", { time: format.dateTime(data.at, "withTime") })}
    </p>
  );
};

const HealthCheckError = ({ resetErrorBoundary }: { resetErrorBoundary: () => void }) => {
  const t = useTranslations("system.health");
  return <ErrorState description={t("error")} onRetry={resetErrorBoundary} />;
};

/**
 * Suspense owns loading, ErrorBoundary owns failure (AGENTS.md §4.2). Both live in this client file because
 * `fallbackRender` is a function, and a Server Component cannot pass a function to a Client Component.
 */
export const HealthCheckSection = () => (
  <Suspense fallback={<LoadingState variant="panel" className="min-h-16" />}>
    <ErrorBoundary fallbackRender={({ resetErrorBoundary }) => <HealthCheckError resetErrorBoundary={resetErrorBoundary} />}>
      <HealthCheck />
    </ErrorBoundary>
  </Suspense>
);
