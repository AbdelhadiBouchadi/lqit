import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/shared/page-header";
import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { loadNewSearchParams } from "@/modules/lead-searches/params";
import { NewSearchSection } from "@/modules/lead-searches/ui/views/new-search-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("searches.new");
  return { title: t("metaTitle") };
};

const NewSearchPage = async ({ searchParams }: PageProps<"/recherches/nouvelle">) => {
  const { icp } = await loadNewSearchParams(searchParams);

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const t = await getTranslations("searches.new");
  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.leadSearches.getLaunchContext.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PageHeader title={t("title")} description={t("description")} />
      <NewSearchSection initialIcpId={icp} />
    </HydrationBoundary>
  );
};

export default NewSearchPage;
