import "server-only";

import { tasks } from "@trigger.dev/sdk";
import { and, eq, inArray, type SQL, sql } from "drizzle-orm";
import { nanoid } from "nanoid";

import { db } from "@/database";
import { deepAnalyses } from "@/database/schema";
import { deepCaps, userDeepDaySql } from "@/lib/deep-caps";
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
  caps: { globalCap: number; monthCap: number; userCap?: number };
  // started by the search's own run: no unit moves and no row is written once the user canceled that search
  activeSearch?: boolean;
}

// one statement: the units are claimed (month, then day) and the rows exist only if they were.
// created_at is the claim's own time, so the claim, the rows and any later give-back share one Morocco day
export const admitSql = ({ userId, searchId, batchId, leadIds, now, caps, activeSearch = false }: Admission) => {
  const createdAt = now.toISOString();
  const day = moroccoDay(now);
  const rows = sql.join(
    leadIds.map((leadId, position) => sql`(${nanoid()}, ${userId}, ${leadId}, ${searchId}, ${batchId}, ${position}::int, ${createdAt}::timestamptz)`),
    sql`, `,
  );
  const active = sql`exists (select 1 from p)`;
  // the user's rows already committed today; run under the caller's per-user lock, so a racing start is either seen or waits
  const userOk = caps.userCap === undefined ? null : sql`(select n from u) + ${leadIds.length} <= ${caps.userCap}`;
  const guards = [activeSearch ? active : null, userOk].filter((guard): guard is SQL => guard !== null);
  const guard = guards.length ? sql.join(guards.map((item) => sql`(${item})`), sql` and `) : null;
  const claim = claimCtes({
    key: QUOTA_KEYS.deepSearch,
    day,
    amount: leadIds.length,
    dailyCap: caps.globalCap,
    monthlyCap: caps.monthCap,
    ...(guard ? { guard } : {}),
  });
  const statuses = sql.join(
    ACTIVE_STATUSES.map((status) => sql`${status}`),
    sql`, `,
  );
  const searchCte = activeSearch
    ? sql`p as (select 1 from lead_searches where id = ${searchId} and user_id = ${userId} and status in (${statuses})), `
    : sql``;
  const userCte = userOk ? sql`u as (select count(*)::int as n from deep_analyses where ${userDeepDaySql(userId, day)}), ` : sql``;
  return sql`with ${searchCte}${userCte}${claim},
    inserted as (
      insert into deep_analyses (id, user_id, lead_id, search_id, batch_id, position, created_at)
      select * from (values ${rows}) as v (id, user_id, lead_id, search_id, batch_id, position, created_at)
      where exists (select 1 from d)
      returning id
    )
    select exists (select 1 from m) as month, exists (select 1 from d) as day, (select count(*) from inserted)::int as inserted${activeSearch ? sql`, ${active} as active` : sql``}${userOk ? sql`, ${userOk} as user_ok` : sql``}`;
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
  // the lock lasts the batch's transaction: two starts by one user are admitted one after the other, and under READ
  // COMMITTED the second one's admission statement sees the first one's rows
  const [, admitted] = await db.batch([
    db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`deep-start:${userId}`}, 0))`),
    db.execute<{ month: boolean; day: boolean; inserted: number; active?: boolean; user_ok: boolean }>(
      admitSql({ userId, searchId, batchId, leadIds, now, caps, activeSearch: fromRun }),
    ),
  ]);
  const [result] = admitted.rows;
  if (fromRun && result && !result.active) throw new DeepStartError(DEEP_ERROR_KEYS.notActive, "cap");
  if (!result || Number(result.inserted) === 0) {
    if (result?.month && !result.day) await db.execute(releaseMonthSql({ key: QUOTA_KEYS.deepSearch, day, amount: leadIds.length }));
    if (result && !result.user_ok) throw new DeepStartError(DEEP_ERROR_KEYS.userCap, "cap");
    const usage = await quotaUsage(QUOTA_KEYS.deepSearch, now);
    throw new DeepStartError(usage.month + leadIds.length > caps.monthCap ? DEEP_ERROR_KEYS.monthCap : DEEP_ERROR_KEYS.globalCap, "cap");
  }

  const ownBatch = and(eq(deepAnalyses.batchId, batchId), eq(deepAnalyses.userId, userId));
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

  // the batch belongs to its run once the trigger is accepted: a lost run id is logged, never a reason to take the batch back
  try {
    // the worker may already have moved the rows on: batch and owner are enough
    await db.update(deepAnalyses).set({ triggerRunId: handle.id }).where(ownBatch);
  } catch (error) {
    console.warn("deep batch run id not saved", { batchId, error: String(error) });
  }
  return { batchId, searchId, runId: handle.id, publicAccessToken: handle.publicAccessToken };
};
