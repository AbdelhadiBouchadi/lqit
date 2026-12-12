"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { CrumbBoundary } from "@/components/shared/crumb-boundary";
import { useTRPC } from "@/trpc/client";

const IcpName = ({ icpId }: { icpId: string }) => {
  const t = useTranslations("icps.detail");
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.icps.getOne.queryOptions({ id: icpId }));
  return <>{data?.name ?? t("notFoundTitle")}</>;
};

// suspends on the slot's prefetch, so the server and the browser render the same name
export const IcpNameCrumb = ({ icpId }: { icpId: string }) => (
  <Suspense fallback={null}>
    <CrumbBoundary>
      <IcpName icpId={icpId} />
    </CrumbBoundary>
  </Suspense>
);
