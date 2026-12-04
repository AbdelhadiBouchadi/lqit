import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { env } from "@/env";
import { getSession } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { HealthCheckSection } from "@/modules/design-system/ui/health-check";
import DesignSystemView from "@/modules/design-system/ui/views/design-system-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("system");
  return { title: t("metaTitle") };
};

/** Dev-only design-system page: a 404 in production, and not in the nav. */
const SystemPage = async () => {
  if (env.NODE_ENV === "production") notFound();

  // reading the session also makes the page dynamic, so the server time is never prerendered
  const session = await getSession();
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.health.check.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DesignSystemView health={<HealthCheckSection />} />
    </HydrationBoundary>
  );
};

export default SystemPage;
