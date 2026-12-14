import { and, count, eq } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles, icps, leads, leadSearches } from "@/database/schema";
import { deepBudget } from "@/lib/deep-caps";
import { isDemoUser } from "@/lib/demo";
import { countUserSearchesToday, userCap } from "@/lib/search-caps";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

// everything the shell shows on every page, in one request; later slices add their counts here
export const dashboardRouter = createTRPCRouter({
  getSummary: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const [profile, [icpCount], [searchCount], [leadCount], used, deep] = await Promise.all([
      db.query.businessProfiles.findFirst({
        where: eq(businessProfiles.userId, userId),
        columns: { companyName: true },
      }),
      db
        .select({ total: count() })
        .from(icps)
        .where(and(eq(icps.userId, userId), eq(icps.status, "active"))),
      db.select({ total: count() }).from(leadSearches).where(eq(leadSearches.userId, userId)),
      db.select({ total: count() }).from(leads).where(eq(leads.userId, userId)),
      countUserSearchesToday(userId, new Date()),
      deepBudget(userId),
    ]);
    return {
      // read from the session on the server: nothing the client sends can turn it on or off
      isDemo: isDemoUser(ctx.auth.user),
      companyName: profile?.companyName ?? null,
      counts: { icps: icpCount?.total ?? 0, searches: searchCount?.total ?? 0, leads: leadCount?.total ?? 0 },
      usageToday: { used, cap: userCap() },
      deepUsage: { today: deep.userToday, cap: deep.userCap, month: deep.month, monthCap: deep.monthCap },
    };
  }),
});
