import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { Breadcrumbs } from "@/modules/dashboard/ui/breadcrumbs";
import { ICP_LIST_PATH } from "@/modules/icps/constants";
import { IcpNameCrumb } from "@/modules/icps/ui/icp-name-crumb";
import { getQueryClient, trpc } from "@/trpc/server";

// its own prefetch: the slot renders beside the page, not inside its HydrationBoundary
const IcpBreadcrumb = async ({ params }: PageProps<"/icp/[icpId]">) => {
  const { icpId } = await params;
  const t = await getTranslations("dashboard.nav");
  const queryClient = getQueryClient();
  if (await getSession()) void queryClient.prefetchQuery(trpc.icps.getOne.queryOptions({ id: icpId }));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Breadcrumbs items={[{ label: t("icps"), href: ICP_LIST_PATH }, { label: <IcpNameCrumb icpId={icpId} /> }]} />
    </HydrationBoundary>
  );
};

export default IcpBreadcrumb;
