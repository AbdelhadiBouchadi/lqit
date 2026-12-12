"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Suspense } from "react";

import { CrumbBoundary } from "@/components/shared/crumb-boundary";
import { useTRPC } from "@/trpc/client";

const LeadName = ({ leadId }: { leadId: string }) => {
  const t = useTranslations("leads.detail");
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.leads.getOne.queryOptions({ id: leadId }));
  return <>{data?.companyName ?? t("notFoundTitle")}</>;
};

// suspends on the slot's prefetch, so the server and the browser render the same name
export const LeadNameCrumb = ({ leadId }: { leadId: string }) => (
  <Suspense fallback={null}>
    <CrumbBoundary>
      <LeadName leadId={leadId} />
    </CrumbBoundary>
  </Suspense>
);
