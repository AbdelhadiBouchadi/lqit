import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";

import { env } from "@/env";
import { HealthCheckSection } from "@/modules/design-system/ui/health-check";
import DesignSystemView from "@/modules/design-system/ui/views/design-system-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("system");
  return { title: t("metaTitle") };
};

/** Dev-only design-system page (prompt 01 §6): absent from production builds, not in the nav. */
const SystemPage = async () => {
  if (env.NODE_ENV === "production") notFound();

  // Stands in for the session read 02-auth adds: render per request, never prerender the server time.
  await connection();

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.health.check.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DesignSystemView health={<HealthCheckSection />} />
    </HydrationBoundary>
  );
};

export default SystemPage;
