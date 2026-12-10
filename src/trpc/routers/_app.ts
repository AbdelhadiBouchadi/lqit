import { businessProfileRouter } from "@/modules/business-profile/server/procedures";
import { dashboardRouter } from "@/modules/dashboard/server/procedures";
import { icpsRouter } from "@/modules/icps/server/procedures";
import { leadSearchesRouter } from "@/modules/lead-searches/server/procedures";

import { createTRPCRouter } from "../init";
import { healthRouter } from "./health";

export const appRouter = createTRPCRouter({
  health: healthRouter,
  dashboard: dashboardRouter,
  businessProfile: businessProfileRouter,
  icps: icpsRouter,
  leadSearches: leadSearchesRouter,
});

export type AppRouter = typeof appRouter;
