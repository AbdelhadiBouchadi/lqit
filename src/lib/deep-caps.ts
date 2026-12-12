import "server-only";

import { and, count, eq, sql } from "drizzle-orm";

import { APP_TIME_ZONE } from "@/constants";
import { db } from "@/database";
import { deepAnalyses } from "@/database/schema";
import { env } from "@/env";
import { quotaUsage } from "@/lib/quota";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import { QUOTA_KEYS } from "@/modules/deep-search/constants";
import type { DeepBudgetCounts } from "@/modules/deep-search/lib/budget";

// per user, from the rows themselves: the app-wide counters in quota_usage carry no user id.
// With upTo, only the rows inserted up to that start count, so of two racing starts the later one is refused
export const countUserDeepToday = async (userId: string, now: Date, upTo?: { createdAt: Date; batchId: string }) => {
  const [row] = await db
    .select({ total: count() })
    .from(deepAnalyses)
    .where(
      and(
        eq(deepAnalyses.userId, userId),
        eq(deepAnalyses.countsTowardCap, true),
        sql`(${deepAnalyses.createdAt} at time zone ${APP_TIME_ZONE})::date = ${moroccoDay(now)}::date`,
        upTo ? sql`(${deepAnalyses.createdAt}, ${deepAnalyses.batchId}) <= (${upTo.createdAt.toISOString()}::timestamptz, ${upTo.batchId})` : undefined,
      ),
    );
  return row?.total ?? 0;
};

export const deepCaps = () => ({
  userCap: env.DEEP_DAILY_CAP_PER_USER,
  globalCap: env.DEEP_DAILY_CAP_GLOBAL,
  monthCap: env.DEEP_MONTHLY_CAP,
  browserSecondsCap: env.BROWSER_SECONDS_MONTHLY_CAP,
  sessionSeconds: env.DEEP_SESSION_SECONDS,
});

export const deepBudget = async (userId: string, now = new Date()): Promise<DeepBudgetCounts> => {
  const [userToday, searches, seconds] = await Promise.all([
    countUserDeepToday(userId, now),
    quotaUsage(QUOTA_KEYS.deepSearch, now),
    quotaUsage(QUOTA_KEYS.browserSeconds, now),
  ]);
  return { userToday, globalToday: searches.today, month: searches.month, browserSecondsMonth: seconds.month, ...deepCaps() };
};
