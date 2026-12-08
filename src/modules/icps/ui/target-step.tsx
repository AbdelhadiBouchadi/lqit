"use client";

import { PencilLineIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { AFTER_ONBOARDING_PATH } from "@/modules/business-profile/constants";

import { icpPath, NEW_ICP_PATH } from "../constants";
import { useStartSuggest } from "../hooks/use-start-suggest";
import { useSuggestions } from "../hooks/use-suggestions";
import { shouldAutoSuggest } from "../lib/suggest-status";
import { SuggestButton } from "./suggest-button";
import { SuggestionsSection } from "./suggestions-section";

export const TargetStep = () => {
  const t = useTranslations("icps");
  const router = useRouter();
  const { data } = useSuggestions();
  const { start, isPending } = useStartSuggest();

  // decided on the first state only, whatever the answer: dismissing the last card later must not start a run
  const decided = useRef(false);
  const firstState = useRef({ status: data.status, itemCount: data.items.length, remainingToday: data.remainingToday });
  useEffect(() => {
    if (decided.current) return;
    decided.current = true;
    if (shouldAutoSuggest(firstState.current)) start();
  }, [start]);

  const isRunning = isPending || data.status === "running";
  const canAskAgain = !isRunning && data.status !== "failed" && data.items.length === 0;

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6">
      <header className="grid gap-2">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-balance">{t("onboarding.title")}</h1>
        <p className="text-muted-foreground">{t("onboarding.description")}</p>
      </header>

      <SuggestionsSection showHeading={false} onAdded={(id) => router.push(icpPath(id))} />

      {canAskAgain ? (
        <div>
          <SuggestButton remainingToday={data.remainingToday} isBusy={isPending} onClick={start}>
            {t("list.suggest")}
          </SuggestButton>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
        <Button variant="outline" nativeButton={false} render={<Link href={NEW_ICP_PATH} />}>
          <PencilLineIcon data-icon="inline-start" aria-hidden />
          {t("onboarding.createByHand")}
        </Button>
        <Button variant="ghost" nativeButton={false} render={<Link href={AFTER_ONBOARDING_PATH} />}>
          {t("onboarding.skip")}
        </Button>
      </div>
    </div>
  );
};
