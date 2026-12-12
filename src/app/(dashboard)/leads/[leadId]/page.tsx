import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { LeadIdSection } from "@/modules/leads/ui/views/lead-id-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("leads.detail");
  return { title: t("metaTitle") };
};

const LeadPage = async ({ params }: PageProps<"/leads/[leadId]">) => {
  const { leadId } = await params;

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.leads.getOne.queryOptions({ id: leadId }));
  void queryClient.prefetchQuery(trpc.outreach.getByLead.queryOptions({ leadId }));
  void queryClient.prefetchQuery(trpc.deepSearch.getBudget.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <LeadIdSection leadId={leadId} />
    </HydrationBoundary>
  );
};

export default LeadPage;
