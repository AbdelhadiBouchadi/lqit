"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";

import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { useTRPC } from "@/trpc/client";

/**
 * The page prefetched `health.check` on the server, so this reads the hydrated cache and makes no /api/trpc request
 * on first paint. `at` is a Date here only because superjson runs on both ends.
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

export const HealthCheckSection = () => (
  <QueryBoundary
    loading={<LoadingState variant="panel" className="min-h-16" />}
    error={(retry) => <HealthCheckError resetErrorBoundary={retry} />}
  >
    <HealthCheck />
  </QueryBoundary>
);
