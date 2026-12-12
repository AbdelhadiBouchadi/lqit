import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { loadDeepSearchParams } from "@/modules/deep-search/params";
import { AnalysisSection } from "@/modules/deep-search/ui/views/analysis-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("deepSearch");
  return { title: t("metaTitle") };
};

const AnalysisPage = async ({ params, searchParams }: PageProps<"/recherches/[searchId]/analyse">) => {
  const { searchId } = await params;
  const { batchId } = await loadDeepSearchParams(searchParams);

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(
    batchId ? trpc.deepSearch.getBatch.queryOptions({ batchId }) : trpc.deepSearch.getLatestBatch.queryOptions({ searchId }),
  );
  void queryClient.prefetchQuery(trpc.deepSearch.getBudget.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AnalysisSection searchId={searchId} batchId={batchId} />
    </HydrationBoundary>
  );
};

export default AnalysisPage;
