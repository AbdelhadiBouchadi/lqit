import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";
import { SEARCHES_PATH } from "@/modules/lead-searches/constants";
import { SearchNameCrumb } from "@/modules/lead-searches/ui/search-name-crumb";
import { getQueryClient, trpc } from "@/trpc/server";

// its own prefetch: the slot renders beside the page, not inside its HydrationBoundary
const SearchBreadcrumb = async ({ params }: PageProps<"/recherches/[searchId]">) => {
  const { searchId } = await params;
  const t = await getTranslations("dashboard.nav");
  const queryClient = getQueryClient();
  if (await getSession()) void queryClient.prefetchQuery(trpc.leadSearches.getOne.queryOptions({ id: searchId }));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Breadcrumbs items={[{ label: t("searches"), href: SEARCHES_PATH }, { label: <SearchNameCrumb searchId={searchId} /> }]} />
    </HydrationBoundary>
  );
};

export default SearchBreadcrumb;
