import { eq } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles } from "@/database/schema";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

// everything the shell shows on every page, in one request; later slices add their counts here
export const dashboardRouter = createTRPCRouter({
  getSummary: protectedProcedure.query(async ({ ctx }) => {
    const profile = await db.query.businessProfiles.findFirst({
      where: eq(businessProfiles.userId, ctx.auth.user.id),
      columns: { companyName: true },
    });
    return { companyName: profile?.companyName ?? null };
  }),
});
