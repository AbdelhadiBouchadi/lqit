import { and, count, eq } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles, icps } from "@/database/schema";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

// everything the shell shows on every page, in one request; later slices add their counts here
export const dashboardRouter = createTRPCRouter({
  getSummary: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const [profile, [icpCount]] = await Promise.all([
      db.query.businessProfiles.findFirst({
        where: eq(businessProfiles.userId, userId),
        columns: { companyName: true },
      }),
      db
        .select({ total: count() })
        .from(icps)
        .where(and(eq(icps.userId, userId), eq(icps.status, "active"))),
    ]);
    return { companyName: profile?.companyName ?? null, counts: { icps: icpCount?.total ?? 0 } };
  }),
});
