import { auth as triggerAuth, runs } from "@trigger.dev/sdk";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";

import { db } from "@/database";
import { deepAnalyses, leads, leadSearches } from "@/database/schema";
import { liveViewUrl, releaseSession } from "@/lib/browserbase";
import { deepBudget } from "@/lib/deep-caps";
import { assertNotDemo } from "@/lib/demo";
import { settleSql } from "@/lib/quota";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import {
  ACTIVE_DEEP_STATUSES,
  DEEP_ERROR_KEYS,
  DEEP_RUN_DEADLINE_MS,
  DEEP_STEPS_MAX,
  type DeepStepKind,
  LIVE_DEEP_STATUSES,
  QUOTA_KEYS,
} from "../constants";
import { budgetBlock, pickBest, remainingAnalyses } from "../lib/budget";
import { deepAnalysisIdSchema, deepBatchIdSchema, deepSearchIdSchema, deepStartBestSchema, deepStartSchema } from "../schemas";
import { replayFor } from "./replay";
import { DeepStartError, startDeepBatch } from "./start-batch";

const own = (userId: string) => eq(deepAnalyses.userId, userId);
const liveAnalysis = (userId: string, analysisId: string) =>
  and(own(userId), eq(deepAnalyses.id, analysisId), inArray(deepAnalyses.status, [...LIVE_DEEP_STATUSES]));

// read-only, one run, short-lived: the browser can watch this run and nothing else
const liveToken = (runId: string) => triggerAuth.createPublicToken({ scopes: { read: { runs: [runId] } }, expirationTime: "15m" });

const startBatch = async (input: Parameters<typeof startDeepBatch>[0]) => {
  try {
    return await startDeepBatch(input);
  } catch (error) {
    if (error instanceof DeepStartError) {
      throw new TRPCError({ code: error.kind === "cap" ? "FORBIDDEN" : "INTERNAL_SERVER_ERROR", message: error.key });
    }
    throw error;
  }
};

// a row whose run is past any possible end never wrote back: it crashed, and its unit is given back with the move
const settleStale = async (userId: string, batchId: string) => {
  const moved = db
    .update(deepAnalyses)
    .set({ status: "failed", errorKey: DEEP_ERROR_KEYS.failed, countsTowardCap: false, control: "agent", pauseReason: null, endedAt: new Date() })
    .where(
      and(
        own(userId),
        eq(deepAnalyses.batchId, batchId),
        inArray(deepAnalyses.status, [...ACTIVE_DEEP_STATUSES]),
        lt(deepAnalyses.createdAt, new Date(Date.now() - DEEP_RUN_DEADLINE_MS)),
      ),
    )
    .returning({ createdAt: deepAnalyses.createdAt });
  await db.execute(settleSql({ key: QUOTA_KEYS.deepSearch, moved }));
};

type BatchReader = { id: string; email: string };

const readBatch = async (user: BatchReader, batchId: string) => {
  const userId = user.id;
  await settleStale(userId, batchId);
  const rows = await db.query.deepAnalyses.findMany({
    where: and(own(userId), eq(deepAnalyses.batchId, batchId)),
    columns: {
      id: true,
      leadId: true,
      searchId: true,
      batchId: true,
      position: true,
      status: true,
      control: true,
      pauseReason: true,
      steps: true,
      scoreBefore: true,
      scoreAfter: true,
      browserSeconds: true,
      pagesVisited: true,
      startedAt: true,
      endedAt: true,
      errorKey: true,
      createdAt: true,
    },
    with: {
      lead: { columns: { companyName: true, score: true }, with: { signals: { columns: { kind: true, sourceKind: true } } } },
      search: { columns: { icpSnapshot: true } },
    },
    orderBy: asc(deepAnalyses.position),
  });
  const [first] = rows;
  if (!first) return null;
  // the batch's search is the same on every row: only the first one's snapshot is read
  const analyses = rows.map(({ lead, ...row }) => ({
    ...row,
    search: undefined,
    companyName: lead.companyName,
    leadScore: lead.score,
    deepSignals: lead.signals.filter((signal) => signal.sourceKind === "deep_search").map((signal) => signal.kind),
  }));
  return {
    batchId,
    searchId: first.searchId,
    icpName: first.search.icpSnapshot.name,
    cities: first.search.icpSnapshot.cities,
    active: analyses.some((row) => ACTIVE_DEEP_STATUSES.includes(row.status)),
    analyses,
    replay: replayFor(user, batchId),
  };
};

// one journal row written by the user's own action, timed from the session start like the agent's
const appendUserStep = (kind: DeepStepKind, messageKey: string) => {
  const step = sql`jsonb_build_array(jsonb_build_object('at', greatest(0, floor(extract(epoch from (now() - coalesce(${deepAnalyses.startedAt}, now())))))::int, 'kind', ${kind}::text, 'messageKey', ${messageKey}::text, 'params', '{}'::jsonb))`;
  return sql`case when jsonb_array_length(${deepAnalyses.steps}) >= ${DEEP_STEPS_MAX} then ${deepAnalyses.steps} else ${deepAnalyses.steps} || ${step} end`;
};

const control = async (
  user: { id: string; email: string },
  analysisId: string,
  patch: Partial<typeof deepAnalyses.$inferInsert>,
  step: { kind: DeepStepKind; messageKey: string },
) => {
  // the demo never has a live analysis; refused anyway, before any write
  assertNotDemo(user);
  const userId = user.id;
  const [row] = await db
    .update(deepAnalyses)
    .set({ ...patch, steps: appendUserStep(step.kind, step.messageKey) })
    .where(liveAnalysis(userId, analysisId))
    .returning({ id: deepAnalyses.id, status: deepAnalyses.status, control: deepAnalyses.control });
  if (!row) throw new TRPCError({ code: "CONFLICT", message: DEEP_ERROR_KEYS.notActive });
  return row;
};

export const deepSearchRouter = createTRPCRouter({
  getBudget: protectedProcedure.query(async ({ ctx }) => {
    const budget = await deepBudget(ctx.auth.user.id);
    return { ...budget, remaining: remainingAnalyses(budget), blockedBy: budgetBlock(budget) };
  }),

  start: protectedProcedure.input(deepStartSchema).mutation(async ({ ctx, input }) => {
    assertNotDemo(ctx.auth.user);
    const userId = ctx.auth.user.id;
    const leadIds = [...new Set(input.leadIds)];
    const rows = await db.query.leads.findMany({
      where: and(eq(leads.userId, userId), inArray(leads.id, leadIds)),
      columns: { id: true, searchId: true },
    });
    if (rows.length !== leadIds.length) throw new TRPCError({ code: "NOT_FOUND", message: DEEP_ERROR_KEYS.notFound });
    const searchIds = new Set(rows.map((row) => row.searchId));
    const [searchId] = searchIds;
    if (searchIds.size !== 1 || !searchId) throw new TRPCError({ code: "BAD_REQUEST", message: DEEP_ERROR_KEYS.sameSearch });
    // the order the user gave: the first lead is analysed first
    return startBatch({ userId, searchId, leadIds });
  }),

  startBest: protectedProcedure.input(deepStartBestSchema).mutation(async ({ ctx, input }) => {
    assertNotDemo(ctx.auth.user);
    const userId = ctx.auth.user.id;
    const search = await db.query.leadSearches.findFirst({
      where: and(eq(leadSearches.userId, userId), eq(leadSearches.id, input.searchId)),
      columns: { id: true },
    });
    if (!search) throw new TRPCError({ code: "NOT_FOUND", message: "errors.searches.notFound" });
    const [ownLeads, analysed, budget] = await Promise.all([
      db.query.leads.findMany({ where: and(eq(leads.userId, userId), eq(leads.searchId, search.id)), columns: { id: true, score: true, createdAt: true } }),
      db
        .select({ leadId: deepAnalyses.leadId })
        .from(deepAnalyses)
        .where(and(own(userId), eq(deepAnalyses.searchId, search.id), ne(deepAnalyses.status, "failed"))),
      deepBudget(userId),
    ]);
    const blocked = budgetBlock(budget);
    if (blocked) throw new TRPCError({ code: "FORBIDDEN", message: blocked });
    const best = pickBest(ownLeads, new Set(analysed.map((row) => row.leadId)), remainingAnalyses(budget));
    if (best.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: DEEP_ERROR_KEYS.noLeads });
    return startBatch({ userId, searchId: search.id, leadIds: best.map((lead) => lead.id) });
  }),

  // null, not NOT_FOUND: the page shows «introuvable» for a foreign or deleted batch
  getBatch: protectedProcedure.input(deepBatchIdSchema).query(({ ctx, input }) => readBatch(ctx.auth.user, input.batchId)),

  getLatestBatch: protectedProcedure.input(deepSearchIdSchema).query(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const [latest] = await db
      .select({ batchId: deepAnalyses.batchId })
      .from(deepAnalyses)
      .where(and(own(userId), eq(deepAnalyses.searchId, input.searchId)))
      .orderBy(desc(deepAnalyses.createdAt), desc(deepAnalyses.id))
      .limit(1);
    return latest ? readBatch(ctx.auth.user, latest.batchId) : null;
  }),

  getLiveToken: protectedProcedure.input(deepBatchIdSchema).query(async ({ ctx, input }) => {
    const row = await db.query.deepAnalyses.findFirst({
      where: and(own(ctx.auth.user.id), eq(deepAnalyses.batchId, input.batchId), inArray(deepAnalyses.status, [...ACTIVE_DEEP_STATUSES])),
      columns: { triggerRunId: true },
    });
    if (!row?.triggerRunId) return null;
    return { runId: row.triggerRunId, publicAccessToken: await liveToken(row.triggerRunId) };
  }),

  // the url lets anyone holding it drive the browser: it is asked for, used in memory, and never kept
  getLiveView: protectedProcedure.input(deepAnalysisIdSchema).query(async ({ ctx, input }) => {
    assertNotDemo(ctx.auth.user);
    const row = await db.query.deepAnalyses.findFirst({
      where: liveAnalysis(ctx.auth.user.id, input.analysisId),
      columns: { browserbaseSessionId: true },
    });
    if (!row?.browserbaseSessionId) return null;
    const url = await liveViewUrl(row.browserbaseSessionId).catch(() => null);
    return url ? { url } : null;
  }),

  takeOver: protectedProcedure
    .input(deepAnalysisIdSchema)
    .mutation(({ ctx, input }) =>
      control(ctx.auth.user, input.analysisId, { control: "user", status: "waiting_user", pauseReason: "user" }, { kind: "takeover", messageKey: "takeover" }),
    ),

  handBack: protectedProcedure
    .input(deepAnalysisIdSchema)
    .mutation(({ ctx, input }) =>
      control(ctx.auth.user, input.analysisId, { control: "agent", status: "running", pauseReason: null }, { kind: "handback", messageKey: "handback" }),
    ),

  skip: protectedProcedure
    .input(deepAnalysisIdSchema)
    .mutation(({ ctx, input }) =>
      control(ctx.auth.user, input.analysisId, { skipRequested: true, control: "agent", status: "running", pauseReason: null }, { kind: "skip", messageKey: "userSkip" }),
    ),

  stop: protectedProcedure.input(deepBatchIdSchema).mutation(async ({ ctx, input }) => {
    assertNotDemo(ctx.auth.user);
    const userId = ctx.auth.user.id;
    const activeBatch = and(own(userId), eq(deepAnalyses.batchId, input.batchId), inArray(deepAnalyses.status, [...ACTIVE_DEEP_STATUSES]));
    const rows = await db.query.deepAnalyses.findMany({ where: activeBatch, columns: { triggerRunId: true, browserbaseSessionId: true } });
    if (rows.length === 0) throw new TRPCError({ code: "CONFLICT", message: DEEP_ERROR_KEYS.notActive });
    // stopped analyses spent quota, so they keep counting; what was found stays on the lead
    const updated = await db
      .update(deepAnalyses)
      .set({ status: "canceled", control: "agent", pauseReason: null, endedAt: new Date() })
      .where(activeBatch)
      .returning({ id: deepAnalyses.id });
    const runId = rows.find((row) => row.triggerRunId)?.triggerRunId;
    if (runId) {
      try {
        await runs.cancel(runId);
      } catch {
        // an already-finished run can't be canceled; the rows are settled above either way
      }
    }
    // in case the run's own cleanup doesn't get to run after the cancel
    for (const row of rows) if (row.browserbaseSessionId) await releaseSession(row.browserbaseSessionId).catch(() => undefined);
    return { batchId: input.batchId, canceled: updated.length };
  }),
});
