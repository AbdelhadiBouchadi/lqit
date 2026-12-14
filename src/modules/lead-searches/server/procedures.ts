import { auth as triggerAuth, runs, tasks } from "@trigger.dev/sdk";
import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/database";
import { icps, leads, leadSearches, places } from "@/database/schema";
import { env } from "@/env";
import { assertNotDemo } from "@/lib/demo";
import { placesWhere } from "@/lib/places";
import { deepBudget } from "@/lib/deep-caps";
import { countAllSearchesToday, countUserSearchesToday, globalCap, userCap } from "@/lib/search-caps";
import { budgetBlock, remainingAnalyses } from "@/modules/deep-search/lib/budget";
import { checkRun } from "@/lib/trigger-runs";
import type { runLeadSearchTask } from "@/trigger/run-lead-search";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import {
  ACTIVE_STATUSES,
  LEAD_SEARCH_TASK_ID,
  type LeadSearchStatus, RUN_TTL_S, SEARCH_ERROR_KEYS, SEARCHES_PAGE_SIZE } from "../constants";
import { buildPlacesQuery } from "../lib/build-places-query";
import { closeProgress, initialProgress } from "../lib/progress";
import { resolveStaleSearch } from "../lib/run-state";
import { type IcpSnapshot, leadSearchCreateSchema, leadSearchGetManySchema, leadSearchIdSchema, type SearchProgress } from "../schemas";

const ownSearch = (userId: string, id: string) => and(eq(leadSearches.userId, userId), eq(leadSearches.id, id));
const activeSearch = (userId: string, id: string) => and(ownSearch(userId, id), inArray(leadSearches.status, [...ACTIVE_STATUSES]));


// read-only, one run, short-lived: the browser can watch this run and nothing else
const liveToken = (runId: string) => triggerAuth.createPublicToken({ scopes: { read: { runs: [runId] } }, expirationTime: "15m" });

const searchColumns = {
  id: true,
  icpId: true,
  icpSnapshot: true,
  sources: true,
  placesRelease: true,
  targetCount: true,
  status: true,
  countsTowardCap: true,
  triggerRunId: true,
  progress: true,
  aiRequests: true,
  aiRequestBudget: true,
  pagesFetched: true,
  sitesChecked: true,
  placesFound: true,
  placesWithWebsite: true,
  placesWithSocial: true,
  leadsFound: true,
  leadsNew: true,
  leadsKnown: true,
  signalCounts: true,
  providersUsed: true,
  startedAt: true,
  endedAt: true,
  errorKey: true,
  createdAt: true,
  updatedAt: true,
} as const;

// a row whose run died without writing back is ended here, on Trigger.dev's word only
interface SettleRow {
  id: string;
  status: LeadSearchStatus;
  triggerRunId: string | null;
  updatedAt: Date;
  progress: SearchProgress;
}

const settleStale = async (userId: string, row: SettleRow) => {
  const now = new Date();
  const run = row.triggerRunId ? await checkRun(row.triggerRunId) : undefined;
  const fate = resolveStaleSearch(row, now, run);
  if (fate === "keep") return false;
  const rows = await db
    .update(leadSearches)
    .set(
      fate === "failed"
        ? { status: "failed", errorKey: SEARCH_ERROR_KEYS.failed, countsTowardCap: false, endedAt: now, progress: closeProgress(row.progress, now, "failed") }
        : { status: "canceled", endedAt: now, progress: closeProgress(row.progress, now, "skipped") },
    )
    .where(activeSearch(userId, row.id))
    .returning({ id: leadSearches.id });
  return rows.length > 0;
};

// one statement for every profile: «≈ 480 lieux dans la zone» on each card
const countPlacesPerIcp = async (rows: { id: string; sectors: IcpSnapshot["sectors"]; cities: IcpSnapshot["cities"]; radiusKm: number }[]) => {
  const counted = rows.flatMap((row) => {
    const query = buildPlacesQuery(row, { targetCount: 1, minConfidence: env.PLACES_MIN_CONFIDENCE });
    if (query.areas.length === 0 || query.categories.length === 0) return [];
    return [sql`select ${row.id} as icp_id, count(*)::int as total from places p where ${placesWhere(query)}`];
  });
  if (counted.length === 0) return new Map<string, number>();
  const result = await db.execute<{ icp_id: string; total: number }>(sql.join(counted, sql` union all `));
  return new Map(result.rows.map((row) => [row.icp_id, Number(row.total)]));
};

export const leadSearchesRouter = createTRPCRouter({
  getMany: protectedProcedure.input(leadSearchGetManySchema).query(async ({ ctx, input }) => {
    const where = eq(leadSearches.userId, ctx.auth.user.id);
    const [items, [total]] = await Promise.all([
      db
        .select({
          id: leadSearches.id,
          icpId: leadSearches.icpId,
          icpSnapshot: leadSearches.icpSnapshot,
          status: leadSearches.status,
          leadsFound: leadSearches.leadsFound,
          leadsNew: leadSearches.leadsNew,
          aiRequests: leadSearches.aiRequests,
          aiRequestBudget: leadSearches.aiRequestBudget,
          errorKey: leadSearches.errorKey,
          createdAt: leadSearches.createdAt,
        })
        .from(leadSearches)
        .where(where)
        .orderBy(desc(leadSearches.createdAt), desc(leadSearches.id))
        .limit(SEARCHES_PAGE_SIZE)
        .offset((input.page - 1) * SEARCHES_PAGE_SIZE),
      db.select({ count: count() }).from(leadSearches).where(where),
    ]);
    const totalCount = total?.count ?? 0;
    return { items, total: totalCount, totalPages: Math.max(1, Math.ceil(totalCount / SEARCHES_PAGE_SIZE)) };
  }),

  getOne: protectedProcedure.input(leadSearchIdSchema).query(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const read = () => db.query.leadSearches.findFirst({ where: ownSearch(userId, input.id), columns: searchColumns });
    // null, not NOT_FOUND: the page shows «introuvable» for a foreign or deleted id, like the ICP page
    let row = await read();
    if (!row) return null;
    if (ACTIVE_STATUSES.includes(row.status) && (await settleStale(userId, row))) row = await read();
    if (!row) return null;
    const [existing] = await db.select({ total: count() }).from(leads).where(eq(leads.userId, userId));
    return { ...row, totalLeads: existing?.total ?? 0 };
  }),

  getFoundLeads: protectedProcedure.input(leadSearchIdSchema).query(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const rows = await db.query.leads.findMany({
      where: and(eq(leads.userId, userId), eq(leads.searchId, input.id)),
      columns: { id: true, companyName: true, neighbourhood: true, locality: true, cityKey: true, score: true, fitScore: true, needScore: true, createdAt: true },
      with: { signals: { columns: { kind: true, points: true } } },
      orderBy: [desc(leads.score), desc(leads.createdAt)],
      limit: 30,
    });
    return rows.map(({ signals, ...lead }) => ({
      ...lead,
      topSignal: [...signals].sort((a, b) => b.points - a.points)[0]?.kind ?? null,
    }));
  }),

  getLiveToken: protectedProcedure.input(leadSearchIdSchema).query(async ({ ctx, input }) => {
    const row = await db.query.leadSearches.findFirst({
      where: activeSearch(ctx.auth.user.id, input.id),
      columns: { triggerRunId: true },
    });
    if (!row?.triggerRunId) return null;
    return { runId: row.triggerRunId, publicAccessToken: await liveToken(row.triggerRunId) };
  }),

  cancel: protectedProcedure.input(leadSearchIdSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const row = await db.query.leadSearches.findFirst({
      where: activeSearch(userId, input.id),
      columns: { id: true, triggerRunId: true, progress: true },
    });
    if (!row) throw new TRPCError({ code: "CONFLICT", message: "errors.searches.notActive" });
    if (row.triggerRunId) {
      try {
        await runs.cancel(row.triggerRunId);
      } catch {
        // an already-finished run can't be canceled; the guarded update below settles the row either way
      }
    }
    const now = new Date();
    // a canceled search spent quota, so it keeps counting toward the cap; saved leads stay
    const [updated] = await db
      .update(leadSearches)
      .set({ status: "canceled", endedAt: now, progress: closeProgress(row.progress, now, "skipped") })
      .where(activeSearch(userId, input.id))
      .returning({ id: leadSearches.id });
    if (!updated) throw new TRPCError({ code: "CONFLICT", message: "errors.searches.notActive" });
    return updated;
  }),

  getLaunchContext: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const now = new Date();
    const [icpRows, leadCounts, used, usedGlobal, [release], deep] = await Promise.all([
      db.query.icps.findMany({
        where: and(eq(icps.userId, userId), eq(icps.status, "active")),
        columns: { id: true, name: true, sectors: true, cities: true, radiusKm: true },
        orderBy: [desc(icps.updatedAt), desc(icps.id)],
      }),
      db
        .select({ icpId: leads.icpId, total: count() })
        .from(leads)
        .where(eq(leads.userId, userId))
        .groupBy(leads.icpId),
      countUserSearchesToday(userId, now),
      countAllSearchesToday(now),
      db.select({ release: places.release, importedAt: places.importedAt }).from(places).limit(1),
      deepBudget(userId, now),
    ]);
    const placesByIcp = await countPlacesPerIcp(icpRows);
    const leadsByIcp = new Map(leadCounts.map((row) => [row.icpId, row.total]));
    return {
      icps: icpRows.map((icp) => ({
        ...icp,
        leadCount: leadsByIcp.get(icp.id) ?? 0,
        placesAvailable: placesByIcp.get(icp.id) ?? 0,
      })),
      usageToday: { used, cap: userCap() },
      globalCapReached: usedGlobal >= globalCap(),
      placesRelease: release ?? null,
      deepBudget: { ...deep, remaining: remainingAnalyses(deep), blockedBy: budgetBlock(deep) },
    };
  }),

  create: protectedProcedure.input(leadSearchCreateSchema).mutation(async ({ ctx, input }) => {
    assertNotDemo(ctx.auth.user);
    const userId = ctx.auth.user.id;
    const now = new Date();
    const icp = await db.query.icps.findFirst({
      where: and(eq(icps.userId, userId), eq(icps.id, input.icpId), eq(icps.status, "active")),
      columns: { id: true, name: true, sectors: true, cities: true, radiusKm: true, targetSize: true, wantedSignals: true, excludes: true },
    });
    if (!icp) throw new TRPCError({ code: "NOT_FOUND", message: "errors.icps.notFound" });

    const { id: icpId, ...snapshot } = icp;
    // neon-http has no transactions: insert first, then count with the new row in, and take it back if over a cap
    const [row] = await db
      .insert(leadSearches)
      .values({ userId, icpId, icpSnapshot: snapshot, targetCount: input.targetCount, progress: initialProgress({ deepSearch: input.deepSearchBest }) })
      .returning({ id: leadSearches.id });
    if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "errors.generic" });

    const [used, usedGlobal] = await Promise.all([countUserSearchesToday(userId, now), countAllSearchesToday(now)]);
    const refusal = used > userCap() ? "errors.searches.userCapReached" : usedGlobal > globalCap() ? "errors.searches.globalCapReached" : null;
    if (refusal) {
      await db.delete(leadSearches).where(ownSearch(userId, row.id));
      throw new TRPCError({ code: "FORBIDDEN", message: refusal });
    }

    let handle: { id: string; publicAccessToken: string };
    try {
      // the ttl ends a run stuck in the queue as EXPIRED, so the row can't wait on it forever
      handle = await tasks.trigger<typeof runLeadSearchTask>(LEAD_SEARCH_TASK_ID, { searchId: row.id, userId }, { ttl: RUN_TTL_S });
    } catch {
      await db
        .update(leadSearches)
        .set({ status: "failed", errorKey: SEARCH_ERROR_KEYS.startFailed, countsTowardCap: false, endedAt: new Date() })
        .where(ownSearch(userId, row.id));
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: SEARCH_ERROR_KEYS.startFailed });
    }

    await db.update(leadSearches).set({ triggerRunId: handle.id }).where(ownSearch(userId, row.id));
    return { searchId: row.id, runId: handle.id, publicAccessToken: handle.publicAccessToken };
  }),
});
