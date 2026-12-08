"use client";

import { useQuery } from "@tanstack/react-query";
import { PlusIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useTRPC } from "@/trpc/client";

import { NEW_ICP_PATH } from "../constants";
import { useStartSuggest } from "../hooks/use-start-suggest";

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
          <Button variant="outline" onClick={start} disabled={isRunning}>
            {isRunning ? <Spinner aria-hidden /> : <SparklesIcon data-icon="inline-start" aria-hidden />}
            {t("suggest")}
          </Button>
          <Button nativeButton={false} render={<Link href={NEW_ICP_PATH} />}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            {t("new")}
          </Button>
        </>
      }
    />
  );
};
