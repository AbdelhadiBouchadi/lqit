import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { NEW_SEARCH_PATH } from "@/modules/lead-searches/constants";
import { loadSearchesParams } from "@/modules/lead-searches/params";
import { SearchesSection } from "@/modules/lead-searches/ui/views/searches-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("searches.list");
  return { title: t("metaTitle") };
};

const SearchesPage = async ({ searchParams }: PageProps<"/recherches">) => {
  const { page } = await loadSearchesParams(searchParams);

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const t = await getTranslations("searches.list");
  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.leadSearches.getMany.queryOptions({ page }));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button nativeButton={false} render={<Link href={NEW_SEARCH_PATH} />}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            {t("new")}
          </Button>
        }
      />
      <SearchesSection />
    </HydrationBoundary>
  );
};

export default SearchesPage;
