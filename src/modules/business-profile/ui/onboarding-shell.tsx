import { getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";

import { LqitMark } from "@/components/shared/lqit-mark";

import { OnboardingSignOut } from "./onboarding-sign-out";
import { OnboardingStepper } from "./onboarding-stepper";

interface Props {
  children: ReactNode;
}

// no sidebar until the profile exists: the app has nothing to show before it
const OnboardingShell = async ({ children }: Props) => {
  const t = await getTranslations();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="grid grid-cols-[auto_1fr_auto] items-center gap-4 border-b px-4 py-3 sm:px-8 sm:py-4">
        <div className="flex items-center gap-2.5 font-display text-[17px] font-semibold tracking-[-0.01em]">
          <LqitMark className="size-7" />
          {t("app.name")}
        </div>
        <div className="flex justify-center">
          {/* reads the url, so the static shell renders without it */}
          <Suspense fallback={null}>
            <OnboardingStepper />
          </Suspense>
        </div>
        <OnboardingSignOut />
      </header>
      <main id="contenu" className="flex-1 px-4 py-8 sm:px-8 sm:py-10">
        {children}
      </main>
    </div>
  );
};

export default OnboardingShell;
