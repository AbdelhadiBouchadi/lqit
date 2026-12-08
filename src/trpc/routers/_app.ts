import { businessProfileRouter } from "@/modules/business-profile/server/procedures";
import { dashboardRouter } from "@/modules/dashboard/server/procedures";
import { icpsRouter } from "@/modules/icps/server/procedures";

import { createTRPCRouter } from "../init";
import { healthRouter } from "./health";

export const appRouter = createTRPCRouter({
  health: healthRouter,
  dashboard: dashboardRouter,
  businessProfile: businessProfileRouter,
  icps: icpsRouter,
});

export type AppRouter = typeof appRouter;
