import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";
import { LEADS_PATH } from "@/modules/leads/constants";
import { filtersOf } from "@/modules/leads/lib/filter-state";
import { loadLeadsParams } from "@/modules/leads/params";
import { LeadNameCrumb } from "@/modules/leads/ui/lead-name-crumb";
import { LeadNeighbors } from "@/modules/leads/ui/lead-neighbors";
import { getQueryClient, trpc } from "@/trpc/server";

// its own prefetch: the slot renders beside the page, not inside its HydrationBoundary
const LeadBreadcrumb = async ({ params, searchParams }: PageProps<"/leads/[leadId]">) => {
  const { leadId } = await params;
  const filters = filtersOf(await loadLeadsParams(searchParams));
  const t = await getTranslations("dashboard.nav");
  const queryClient = getQueryClient();
  if (await getSession()) {
    void queryClient.prefetchQuery(trpc.leads.getOne.queryOptions({ id: leadId }));
    void queryClient.prefetchQuery(trpc.leads.getNeighbors.queryOptions({ ...filters, id: leadId }));
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
        <Breadcrumbs items={[{ label: t("leads"), href: LEADS_PATH }, { label: <LeadNameCrumb leadId={leadId} /> }]} />
        <LeadNeighbors leadId={leadId} />
      </div>
    </HydrationBoundary>
  );
};

export default LeadBreadcrumb;
