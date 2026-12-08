import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { IcpIdSection } from "@/modules/icps/ui/views/icp-id-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("icps.detail");
  return { title: t("metaTitle") };
};

const IcpPage = async ({ params }: PageProps<"/icp/[icpId]">) => {
  const { icpId } = await params;

  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.icps.getOne.queryOptions({ id: icpId }));

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <IcpIdSection icpId={icpId} />
    </HydrationBoundary>
  );
};

export default IcpPage;
