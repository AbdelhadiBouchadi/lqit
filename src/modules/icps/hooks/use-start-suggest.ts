"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { toast } from "sonner";

import { getErrorMessageKey, useErrorMessage } from "@/hooks/use-error-message";
import { ONBOARDING_PATH } from "@/modules/business-profile/constants";

import { useSuggestIcps } from "./use-icp-mutations";

// without a confirmed business profile the model has nothing to read: the toast sends the user to finish it
export const useStartSuggest = () => {
  const t = useTranslations("icps.suggestions");
  const toMessage = useErrorMessage();
  const router = useRouter();
  const suggest = useSuggestIcps();
  const { mutate } = suggest;

  const start = useCallback(() => {
    mutate(undefined, {
      onError: (error) => {
        const missing = getErrorMessageKey(error) === "errors.icps.profileMissing";
        toast.error(toMessage(error), {
          action: missing ? { label: t("completeProfile"), onClick: () => router.push(ONBOARDING_PATH) } : undefined,
        });
      },
    });
  }, [mutate, toMessage, t, router]);

  return { start, isPending: suggest.isPending };
};
