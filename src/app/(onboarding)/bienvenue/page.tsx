import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { AFTER_ONBOARDING_PATH, ONBOARDING_PATH } from "@/modules/business-profile/constants";
import { loadOnboardingParams } from "@/modules/business-profile/params";
import { OnboardingSection } from "@/modules/business-profile/ui/views/onboarding-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("onboarding");
  return { title: t("metaTitle") };
};

const WelcomePage = async ({ searchParams }: PageProps<"/bienvenue">) => {
  const { step } = await loadOnboardingParams(searchParams);

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  // awaited, not streamed: a confirmed profile leaves before anything renders
  const queryClient = getQueryClient();
  const profile = await queryClient.fetchQuery(trpc.businessProfile.get.queryOptions());

  // the target step needs a saved profile to suggest from; the first two steps are done once it's saved
  if (step === "cible") {
    if (!profile?.confirmedAt) redirect(ONBOARDING_PATH);
    void queryClient.prefetchQuery(trpc.icps.getSuggestions.queryOptions());
  } else if (profile?.confirmedAt) {
    redirect(AFTER_ONBOARDING_PATH);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <OnboardingSection />
    </HydrationBoundary>
  );
};

export default WelcomePage;
