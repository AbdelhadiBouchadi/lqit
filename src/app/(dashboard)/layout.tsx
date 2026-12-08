import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { getSession } from "@/lib/auth";
import DashboardShell from "@/modules/dashboard/ui/dashboard-shell";
import { getQueryClient, trpc } from "@/trpc/server";

interface Props {
  children: ReactNode;
  breadcrumb: ReactNode;
}

// never redirects: each page checks its own session. The summary is awaited, not streamed: the sidebar reads it
// with useQuery, which renders nothing on the server for a pending query and would then mismatch on hydration
const DashboardLayout = async ({ children, breadcrumb }: Props) => {
  const session = await getSession();
  const queryClient = getQueryClient();
  if (session) await queryClient.prefetchQuery(trpc.dashboard.getSummary.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardShell breadcrumb={breadcrumb}>{children}</DashboardShell>
    </HydrationBoundary>
  );
};

export default DashboardLayout;
