"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";

import { useTRPC } from "@/trpc/client";

/**
 * Plumbing proof, not a design: the page prefetched `health.check` on the server, so this
 * useSuspenseQuery reads the hydrated cache and makes no /api/trpc request on first paint.
 * `at` is a Date here only because superjson runs on both ends.
 */
const HomeView = () => {
  const t = useTranslations("home");
  const format = useFormatter();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.health.check.queryOptions());

  return (
    <main className="mx-auto max-w-xl space-y-2 p-8">
      <h1 className="text-lg font-medium">{t("title")}</h1>
      <p>{t("intro")}</p>
      <p data-testid="server-time">{t("serverTime", { time: format.dateTime(data.at, "withTime") })}</p>
    </main>
  );
};

export const HomeViewLoading = () => {
  const t = useTranslations("home");
  return <p className="p-8">{t("loading")}</p>;
};

export const HomeViewError = () => {
  const t = useTranslations("home");
  return (
    <p role="alert" className="p-8">
      {t("error")}
    </p>
  );
};

export default HomeView;
