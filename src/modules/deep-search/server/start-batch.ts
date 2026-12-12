import "server-only";

import { tasks } from "@trigger.dev/sdk";
import { and, eq, inArray, sql } from "drizzle-orm";
import { nanoid } from "nanoid";

import { db } from "@/database";
import { deepAnalyses } from "@/database/schema";
import { countUserDeepToday, deepCaps } from "@/lib/deep-caps";
import { claimCtes, quotaUsage, releaseMonthSql, settleSql } from "@/lib/quota";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import { ACTIVE_STATUSES } from "@/modules/lead-searches/constants";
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

interface Admission {
  userId: string;
  searchId: string;
  batchId: string;
  leadIds: readonly string[];
  now: Date;
  caps: { globalCap: number; monthCap: number };
  // started by the search's own run: no unit moves and no row is written once the user canceled that search
  activeSearch?: boolean;
}

// one statement: the units are claimed (month, then day) and the rows exist only if they were.
// created_at is the claim's own time, so the claim, the rows and any later give-back share one Morocco day
export const admitSql = ({ userId, searchId, batchId, leadIds, now, caps, activeSearch = false }: Admission) => {
  const createdAt = now.toISOString();
  const rows = sql.join(
    leadIds.map((leadId, position) => sql`(${nanoid()}, ${userId}, ${leadId}, ${searchId}, ${batchId}, ${position}::int, ${createdAt}::timestamptz)`),
    sql`, `,
  );
  const active = sql`exists (select 1 from p)`;
  const claim = claimCtes({
    key: QUOTA_KEYS.deepSearch,
    day: moroccoDay(now),
    amount: leadIds.length,
    dailyCap: caps.globalCap,
    monthlyCap: caps.monthCap,
    ...(activeSearch ? { guard: active } : {}),
  });
  const statuses = sql.join(
    ACTIVE_STATUSES.map((status) => sql`${status}`),
    sql`, `,
  );
  const searchCte = activeSearch
    ? sql`p as (select 1 from lead_searches where id = ${searchId} and user_id = ${userId} and status in (${statuses})), `
    : sql``;
  return sql`with ${searchCte}${claim},
    inserted as (
      insert into deep_analyses (id, user_id, lead_id, search_id, batch_id, position, created_at)
      select * from (values ${rows}) as v (id, user_id, lead_id, search_id, batch_id, position, created_at)
      where exists (select 1 from d)
      returning id
    )
    select exists (select 1 from m) as month, exists (select 1 from d) as day, (select count(*) from inserted)::int as inserted${activeSearch ? sql`, ${active} as active` : sql``}`;
};

// the caller has checked that every lead is the user's and from this search
export const startDeepBatch = async ({
  userId,
  searchId,
  leadIds,
  now = new Date(),
  fromRun = false,
}: {
  userId: string;
  searchId: string;
  leadIds: readonly string[];
  now?: Date;
  // the search's own run, while that search may still be canceled; a start from the search page comes after it ended
  fromRun?: boolean;
}) => {
  const caps = deepCaps();
  const day = moroccoDay(now);
  // the browser minutes are claimed by the run itself; refusing here spares a batch that could only fail
  const seconds = await quotaUsage(QUOTA_KEYS.browserSeconds, now);
  if (seconds.month + caps.sessionSeconds > caps.browserSecondsCap) throw new DeepStartError(DEEP_ERROR_KEYS.monthBudget, "cap");

  const batchId = nanoid();
  const admitted = await db.execute<{ month: boolean; day: boolean; inserted: number; active?: boolean }>(
    admitSql({ userId, searchId, batchId, leadIds, now, caps, activeSearch: fromRun }),
  );
  const [result] = admitted.rows;
  if (fromRun && result && !result.active) throw new DeepStartError(DEEP_ERROR_KEYS.notActive, "cap");
  if (!result || Number(result.inserted) === 0) {
    if (result?.month && !result.day) await db.execute(releaseMonthSql({ key: QUOTA_KEYS.deepSearch, day, amount: leadIds.length }));
    const usage = await quotaUsage(QUOTA_KEYS.deepSearch, now);
    throw new DeepStartError(usage.month + leadIds.length > caps.monthCap ? DEEP_ERROR_KEYS.monthCap : DEEP_ERROR_KEYS.globalCap, "cap");
  }

  const ownBatch = and(eq(deepAnalyses.batchId, batchId), eq(deepAnalyses.userId, userId));
  // the delete and the give-back are one statement: a unit leaves the counter only with its row
  const refuse = () =>
    db.execute(settleSql({ key: QUOTA_KEYS.deepSearch, moved: db.delete(deepAnalyses).where(ownBatch).returning({ createdAt: deepAnalyses.createdAt }) }));

  try {
    if ((await countUserDeepToday(userId, now, { createdAt: now, batchId })) > caps.userCap) throw new DeepStartError(DEEP_ERROR_KEYS.userCap, "cap");

    let handle: { id: string; publicAccessToken: string };
    try {
      handle = await tasks.trigger<typeof runDeepSearchTask>(DEEP_TASK_ID, { batchId, userId }, { ttl: DEEP_RUN_TTL_S });
    } catch {
      // only rows still queued move to failed, and only they give their unit back
      await db.execute(
        settleSql({
          key: QUOTA_KEYS.deepSearch,
          moved: db
            .update(deepAnalyses)
            .set({ status: "failed", errorKey: DEEP_ERROR_KEYS.startFailed, countsTowardCap: false, endedAt: new Date() })
            .where(and(ownBatch, inArray(deepAnalyses.status, ["queued"])))
            .returning({ createdAt: deepAnalyses.createdAt }),
        }),
      );
      throw new DeepStartError(DEEP_ERROR_KEYS.startFailed, "start");
    }

    // the worker may already have moved the rows on: batch and owner are enough
    await db.update(deepAnalyses).set({ triggerRunId: handle.id }).where(ownBatch);
    return { batchId, searchId, runId: handle.id, publicAccessToken: handle.publicAccessToken };
  } catch (error) {
    // a start failure already settled its rows to failed; anything else takes the batch back
    if (!(error instanceof DeepStartError && error.kind === "start")) await refuse();
    throw error;
  }
};
