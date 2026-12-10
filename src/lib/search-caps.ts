import "server-only";

import { and, count, eq, ne, sql } from "drizzle-orm";

import { APP_TIME_ZONE } from "@/constants";
import { db } from "@/database";
import { leadSearches } from "@/database/schema";
import { env } from "@/env";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";

// the same rule as countsTowardCap() in the lead-searches slice, in SQL for the Morocco day
const countingToday = (now: Date) =>
  and(
    eq(leadSearches.countsTowardCap, true),
    ne(leadSearches.status, "failed"),
    sql`(${leadSearches.createdAt} at time zone ${APP_TIME_ZONE})::date = ${moroccoDay(now)}::date`,
  );

export const countUserSearchesToday = async (userId: string, now: Date) => {
  const [row] = await db
    .select({ total: count() })
    .from(leadSearches)
    .where(and(eq(leadSearches.userId, userId), countingToday(now)));
  return row?.total ?? 0;
};

// the app-wide cap protects the shared free quotas, so it counts every user's searches
export const countAllSearchesToday = async (now: Date) => {
  const [row] = await db.select({ total: count() }).from(leadSearches).where(countingToday(now));
  return row?.total ?? 0;
};

export const userCap = () => env.DAILY_RUN_CAP_PER_USER;
export const globalCap = () => env.DAILY_RUN_CAP_GLOBAL;
