import { createTRPCRouter } from "../init";
import { healthRouter } from "./health";

/** The ONLY place slices are registered: one line per slice. */
export const appRouter = createTRPCRouter({
  health: healthRouter,
  // businessProfile: businessProfileRouter,   ← 03-business-profile
});

export type AppRouter = typeof appRouter;
