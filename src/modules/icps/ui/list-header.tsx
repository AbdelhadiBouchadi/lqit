"use client";

import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";

import { DAILY_ICP_SUGGEST_CAP_PER_USER, NEW_ICP_PATH } from "../constants";
import { useStartSuggest } from "../hooks/use-start-suggest";
import { SuggestButton } from "./suggest-button";

// outside the view's Suspense: it reads the prefetched status without suspending
export const ListHeader = () => {
  const t = useTranslations("icps.list");
  const trpc = useTRPC();
  const { data } = useQuery(trpc.icps.getSuggestions.queryOptions());
  const { start, isPending } = useStartSuggest();
  const isRunning = isPending || data?.status === "running";

  return (
    <PageHeader
      title={t("title")}
      description={t("description")}
      actions={
        <>
          <SuggestButton remainingToday={data?.remainingToday ?? DAILY_ICP_SUGGEST_CAP_PER_USER} isBusy={isRunning} onClick={start}>
            {t("suggest")}
          </SuggestButton>
          <Button nativeButton={false} render={<Link href={NEW_ICP_PATH} />}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            {t("new")}
          </Button>
        </>
      }
    />
  );
};
