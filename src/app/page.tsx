import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

import HomeView, { HomeViewError, HomeViewLoading } from "@/modules/home/ui/views/home-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("app");
  // The root layout's title.template only applies to CHILD segments, and `/` is the root segment itself.
  return { title: { absolute: t("name") } };
};

/** A routing shell: (session from 02-auth), prefetch, render the slice's view (docs/03-trpc.md §6). */
const HomePage = async () => {
  // Stands in for the session read 02-auth adds here: render per request, never prerender the server time at build.
  await connection();

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.health.check.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Suspense fallback={<HomeViewLoading />}>
        <ErrorBoundary fallback={<HomeViewError />}>
          <HomeView />
        </ErrorBoundary>
      </Suspense>
    </HydrationBoundary>
  );
};

export default HomePage;
