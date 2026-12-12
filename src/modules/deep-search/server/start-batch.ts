import "server-only";

import { tasks } from "@trigger.dev/sdk";
import { and, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";

import { db } from "@/database";
import { deepAnalyses } from "@/database/schema";
import { countUserDeepToday, deepCaps } from "@/lib/deep-caps";
import { claimQuota, quotaUsage, releaseQuota } from "@/lib/quota";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import type { runDeepSearchTask } from "@/trigger/run-deep-search";

import { DEEP_ERROR_KEYS, DEEP_RUN_TTL_S, DEEP_TASK_ID, type DeepErrorKey, QUOTA_KEYS } from "../constants";

export class DeepStartError extends Error {
  constructor(
    readonly key: DeepErrorKey,
    readonly kind: "cap" | "start",
  ) {
    super(key);
  }
}

// the caller has checked that every lead is the user's and from this search
export const startDeepBatch = async ({ userId, searchId, leadIds, now = new Date() }: { userId: string; searchId: string; leadIds: readonly string[]; now?: Date }) => {
  const caps = deepCaps();
  const day = moroccoDay(now);
  // the browser minutes are claimed by the run itself; refusing here spares a batch that could only fail
  const seconds = await quotaUsage(QUOTA_KEYS.browserSeconds, now);
  if (seconds.month + caps.sessionSeconds > caps.browserSecondsCap) throw new DeepStartError(DEEP_ERROR_KEYS.monthBudget, "cap");

  const batchId = nanoid();
  // neon-http has no transactions: insert first, then count with the new rows in, and take them back if over
  const rows = await db
    .insert(deepAnalyses)
    .values(leadIds.map((leadId, position) => ({ userId, leadId, searchId, batchId, position })))
    .returning({ id: deepAnalyses.id });
  const ownBatch = and(eq(deepAnalyses.batchId, batchId), eq(deepAnalyses.userId, userId));

  let claimed = 0;
  const refuse = async (key: DeepErrorKey) => {
    await db.delete(deepAnalyses).where(ownBatch);
    if (claimed > 0) await releaseQuota(QUOTA_KEYS.deepSearch, { day, amount: claimed });
    throw new DeepStartError(key, "cap");
  };

  if ((await countUserDeepToday(userId, now)) > caps.userCap) await refuse(DEEP_ERROR_KEYS.userCap);
  for (let index = 0; index < rows.length; index++) {
    if (await claimQuota(QUOTA_KEYS.deepSearch, { dailyCap: caps.globalCap, monthlyCap: caps.monthCap }, now)) {
      claimed++;
      continue;
    }
    const usage = await quotaUsage(QUOTA_KEYS.deepSearch, now);
    await refuse(usage.month + 1 > caps.monthCap ? DEEP_ERROR_KEYS.monthCap : DEEP_ERROR_KEYS.globalCap);
  }

  let handle: { id: string; publicAccessToken: string };
  try {
    handle = await tasks.trigger<typeof runDeepSearchTask>(DEEP_TASK_ID, { batchId, userId }, { ttl: DEEP_RUN_TTL_S });
  } catch {
    await db
      .update(deepAnalyses)
      .set({ status: "failed", errorKey: DEEP_ERROR_KEYS.startFailed, countsTowardCap: false, endedAt: new Date() })
      .where(ownBatch);
    await releaseQuota(QUOTA_KEYS.deepSearch, { day, amount: claimed });
    throw new DeepStartError(DEEP_ERROR_KEYS.startFailed, "start");
  }

  await db.update(deepAnalyses).set({ triggerRunId: handle.id }).where(and(ownBatch, inArray(deepAnalyses.status, ["queued"])));
  return { batchId, searchId, runId: handle.id, publicAccessToken: handle.publicAccessToken };
};
