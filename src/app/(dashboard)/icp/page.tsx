import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { ListHeader } from "@/modules/icps/ui/list-header";
import { IcpsSection } from "@/modules/icps/ui/views/icps-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("icps.list");
  return { title: t("metaTitle") };
};

const IcpsPage = async () => {
  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.icps.getMany.queryOptions());
  void queryClient.prefetchQuery(trpc.icps.getSuggestions.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ListHeader />
      <IcpsSection />
    </HydrationBoundary>
  );
};

export default IcpsPage;
