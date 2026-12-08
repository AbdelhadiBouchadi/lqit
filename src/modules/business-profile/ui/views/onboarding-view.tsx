"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { QueryBoundary } from "@/components/shared/query-boundary";
import { TargetStep } from "@/modules/icps/ui/target-step";
import { useTRPC } from "@/trpc/client";

import { useOnboardingStep } from "../../hooks/use-onboarding-step";
import { ProfileStep } from "../profile-step";
import { WebsiteStep } from "../website-step";

const OnboardingView = () => {
  const trpc = useTRPC();
  const { data: profile } = useSuspenseQuery(trpc.businessProfile.get.queryOptions());
  const [step] = useOnboardingStep();

  if (step === "profil") return <ProfileStep profile={profile} />;
  if (step === "cible") return <TargetStep />;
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

export const OnboardingSection = () => (
  <QueryBoundary loading={<OnboardingViewLoading />} error={(retry) => <OnboardingViewError onRetry={retry} />}>
    <OnboardingView />
  </QueryBoundary>
);
