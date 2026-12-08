import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { BusinessProfileSection } from "@/modules/business-profile/ui/views/business-profile-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("businessProfile.company");
  return { title: t("metaTitle") };
};

const CompanyPage = async () => {
  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.businessProfile.get.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <BusinessProfileSection />
    </HydrationBoundary>
  );
};

export default CompanyPage;
