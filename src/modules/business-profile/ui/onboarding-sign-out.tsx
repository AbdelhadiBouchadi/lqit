"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useSignOut } from "@/modules/auth/hooks/use-sign-out";

export const OnboardingSignOut = () => {
  const t = useTranslations("onboarding");
  const { signOut, isSigningOut } = useSignOut();

  return (
    <Button variant="ghost" onClick={signOut} disabled={isSigningOut} aria-busy={isSigningOut}>
      {isSigningOut ? <Spinner aria-hidden /> : null}
      {t("signOut")}
    </Button>
  );
};
