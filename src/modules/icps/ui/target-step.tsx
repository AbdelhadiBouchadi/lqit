"use client";

import { PencilLineIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AFTER_ONBOARDING_PATH } from "@/modules/business-profile/constants";

import { icpPath, NEW_ICP_PATH } from "../constants";
import { useStartSuggest } from "../hooks/use-start-suggest";
import { useSuggestions } from "../hooks/use-suggestions";
import { SuggestionsSection } from "./suggestions-section";

export const TargetStep = () => {
  const t = useTranslations("icps");
  const router = useRouter();
  const { data } = useSuggestions();
  const { start, isPending } = useStartSuggest();

  // one automatic run per visit, and only when there's nothing to show yet
  const asked = useRef(false);
  const shouldAsk = data.status === "idle" && data.items.length === 0;
  useEffect(() => {
    if (!shouldAsk || asked.current) return;
    asked.current = true;
    start();
  }, [shouldAsk, start]);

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
          <Button variant="outline" onClick={start}>
            {isPending ? <Spinner aria-hidden /> : <SparklesIcon data-icon="inline-start" aria-hidden />}
            {t("list.suggest")}
          </Button>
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
