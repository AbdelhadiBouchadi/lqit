import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { SearchIdSection } from "@/modules/lead-searches/ui/views/search-id-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("searches.run");
  return { title: t("metaTitle") };
};

const SearchPage = async ({ params }: PageProps<"/recherches/[searchId]">) => {
  const { searchId } = await params;

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.leadSearches.getOne.queryOptions({ id: searchId }));
  void queryClient.prefetchQuery(trpc.leadSearches.getFoundLeads.queryOptions({ id: searchId }));
  void queryClient.prefetchQuery(trpc.leadSearches.getLiveToken.queryOptions({ id: searchId }));
  void queryClient.prefetchQuery(trpc.deepSearch.getLatestBatch.queryOptions({ searchId }));
  void queryClient.prefetchQuery(trpc.deepSearch.getBudget.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <SearchIdSection searchId={searchId} />
    </HydrationBoundary>
  );
};

export default SearchPage;
