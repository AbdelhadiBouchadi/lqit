"use client";

import { CheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import { ONBOARDING_STEPS } from "../constants";
import { useOnboardingStep } from "../hooks/use-onboarding-step";

export const OnboardingStepper = () => {
  const t = useTranslations("onboarding");
  const [step] = useOnboardingStep();
  const currentIndex = ONBOARDING_STEPS.indexOf(step);

  return (
    <nav aria-label={t("stepsLabel")}>
      <ol className="flex items-center gap-2.5 sm:gap-3">
        {ONBOARDING_STEPS.map((key, index) => {
          const state = index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
          return (
            <li
              key={key}
              aria-current={state === "current" ? "step" : undefined}
              className="flex items-center gap-2.5 text-sm sm:gap-3"
            >
              {index > 0 ? <span aria-hidden className="hidden h-px w-8 bg-border sm:block" /> : null}
              <span
                aria-hidden
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-md border text-[12.5px] font-medium tabular-nums",
                  state === "done" && "border-transparent bg-accent text-accent-foreground",
                  state === "current" && "border-transparent bg-primary text-primary-foreground",
                  state === "upcoming" && "border-border text-muted-foreground",
                )}
              >
                {state === "done" ? <CheckIcon className="size-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  state === "current" ? "font-medium text-foreground" : "text-muted-foreground max-sm:sr-only",
                )}
              >
                {t(`steps.${key}`)}
                {state === "done" ? <span className="sr-only">{t("doneSuffix")}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
