import { businessProfileRouter } from "@/modules/business-profile/server/procedures";
import { dashboardRouter } from "@/modules/dashboard/server/procedures";
import { deepSearchRouter } from "@/modules/deep-search/server/procedures";
import { icpsRouter } from "@/modules/icps/server/procedures";
import { leadSearchesRouter } from "@/modules/lead-searches/server/procedures";
import { leadsRouter } from "@/modules/leads/server/procedures";
import { outreachRouter } from "@/modules/outreach/server/procedures";

import { createTRPCRouter } from "../init";
import { healthRouter } from "./health";

export const appRouter = createTRPCRouter({
  health: healthRouter,
  dashboard: dashboardRouter,
  businessProfile: businessProfileRouter,
  icps: icpsRouter,
  leadSearches: leadSearchesRouter,
  leads: leadsRouter,
  outreach: outreachRouter,
  deepSearch: deepSearchRouter,
});

export type AppRouter = typeof appRouter;
