"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { CrumbBoundary } from "@/components/shared/crumb-boundary";
import { useTRPC } from "@/trpc/client";

const SearchName = ({ searchId }: { searchId: string }) => {
  const t = useTranslations("searches.run");
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.leadSearches.getOne.queryOptions({ id: searchId }));
  return <>{data?.icpSnapshot.name ?? t("notFoundTitle")}</>;
};

// suspends on the prefetch, so the server and the browser render the same name
export const SearchNameCrumb = ({ searchId }: { searchId: string }) => (
  <Suspense fallback={null}>
    <CrumbBoundary>
      <SearchName searchId={searchId} />
    </CrumbBoundary>
  </Suspense>
);
