"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useErrorMessage } from "@/hooks/use-error-message";

import { AFTER_ONBOARDING_PATH } from "../constants";
import { useOnboardingStep } from "../hooks/use-onboarding-step";
import { useUpdateProfile } from "../hooks/use-profile-mutations";
import type { BusinessProfileFormInput } from "../schemas";
import type { BusinessProfileGetOne } from "../types";
import { ProfileForm } from "./profile-form";
import { ManualModePanel, SourcePagesPanel } from "./source-pages-panel";

interface Props {
  profile: BusinessProfileGetOne | null;
}

const FORM_ID = "profil-entreprise";

export const ProfileStep = ({ profile }: Props) => {
  const t = useTranslations("businessProfile.form");
  const toMessage = useErrorMessage();
  const router = useRouter();
  const [, setStep] = useOnboardingStep();
  const update = useUpdateProfile();
  // held through the navigation, so the button doesn't come back to life before the next page shows
  const [isLeaving, setIsLeaving] = useState(false);

  // nothing to correct yet: back to the website step, which also shows a running draft
  const mustGoBack = !profile || profile.draftStatus === "drafting";
  useEffect(() => {
    if (mustGoBack) setStep("site");
  }, [mustGoBack, setStep]);
  if (mustGoBack) return null;

  const isManual = profile.draftedAt === null;
  const isPending = update.isPending || isLeaving;

  const save = (values: BusinessProfileFormInput) => {
    update.mutate(values, {
      onSuccess: () => {
        setIsLeaving(true);
        toast.success(t("saved"));
        // TODO(04): «etape=cible» once the first ICP step exists
        router.push(AFTER_ONBOARDING_PATH);
      },
      onError: (error) => toast.error(toMessage(error)),
    });
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid gap-6">
        <header className="grid gap-2">
          <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-balance">
            {isManual ? t("manualTitle") : t("title")}
          </h1>
          <p className="text-muted-foreground">{t("description")}</p>
        </header>
        <ProfileForm
          key={profile.draftedAt?.getTime() ?? "manual"}
          profile={profile}
          formId={FORM_ID}
          showAiBadges={!isManual}
          isPending={isPending}
          onSubmit={save}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button type="button" variant="outline" size="lg" onClick={() => setStep("site")} disabled={isPending}>
                <ChevronLeftIcon data-icon="inline-start" aria-hidden />
                {t("changeSite")}
              </Button>
              <Button type="submit" size="lg" disabled={isPending}>
                {isPending ? <Spinner aria-hidden /> : null}
                {isPending ? t("saving") : t("saveAndContinue")}
                {isPending ? null : <ChevronRightIcon data-icon="inline-end" aria-hidden />}
              </Button>
            </div>
          }
        />
      </div>
      {isManual ? (
        <ManualModePanel />
      ) : (
        <SourcePagesPanel pages={profile.sourcePages} draftedAt={profile.draftedAt} />
      )}
    </div>
  );
};
