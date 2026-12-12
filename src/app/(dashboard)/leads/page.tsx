import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { loadLeadsParams } from "@/modules/leads/params";
import { LeadsListHeader } from "@/modules/leads/ui/list-header";
import { LeadsSection } from "@/modules/leads/ui/views/leads-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("leads.list");
  return { title: t("metaTitle") };
};

const LeadsPage = async ({ searchParams }: PageProps<"/leads">) => {
  const { page, ...filters } = await loadLeadsParams(searchParams);

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.leads.getMany.queryOptions({ ...filters, page }));
  void queryClient.prefetchQuery(trpc.leads.getFilterOptions.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="grid gap-4">
        <LeadsListHeader />
        <LeadsSection />
      </div>
    </HydrationBoundary>
  );
};

export default LeadsPage;
