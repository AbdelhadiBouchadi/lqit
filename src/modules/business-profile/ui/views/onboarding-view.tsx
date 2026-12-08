"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { useTRPC } from "@/trpc/client";

import { useOnboardingStep } from "../../hooks/use-onboarding-step";
import { ProfileStep } from "../profile-step";
import { WebsiteStep } from "../website-step";

const OnboardingView = () => {
  const trpc = useTRPC();
  const { data: profile } = useSuspenseQuery(trpc.businessProfile.get.queryOptions());
  const [step] = useOnboardingStep();

  if (step === "profil") return <ProfileStep profile={profile} />;
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <WebsiteStep profile={profile} />
    </div>
  );
};

export default OnboardingView;

export const OnboardingViewLoading = () => <LoadingState variant="panel" className="mx-auto max-w-[560px] border-0" />;

export const OnboardingViewError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations("businessProfile.company");
  return <ErrorState title={t("errorTitle")} onRetry={onRetry} className="mx-auto max-w-[560px]" />;
};

// the page is a Server Component and can't pass fallbackRender, so the boundaries live here
export const OnboardingSection = () => (
  <Suspense fallback={<OnboardingViewLoading />}>
    <ErrorBoundary fallbackRender={({ resetErrorBoundary }) => <OnboardingViewError onRetry={resetErrorBoundary} />}>
      <OnboardingView />
    </ErrorBoundary>
  </Suspense>
);
