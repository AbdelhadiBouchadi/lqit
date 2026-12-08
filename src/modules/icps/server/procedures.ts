import { tasks } from "@trigger.dev/sdk";
import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, isNull, lt, ne, or, sql } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles, icps } from "@/database/schema";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import type { suggestIcpsTask } from "@/trigger/suggest-icps";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import { DAILY_ICP_SUGGEST_CAP_PER_USER, ICP_LIMITS, SUGGEST_ICPS_TASK_ID, SUGGEST_RUN_TTL_S } from "../constants";
import { getSuggestRefusal, resolveSuggestStatus, suggestsLeftToday } from "../lib/suggest-status";
import { mapSuggestionRows } from "../lib/suggestion-rows";
import { icpFormSchema, icpIdSchema, icpUpdateSchema, toIcpRow } from "../schemas";
import { markSuggestFailed, sameRunningRun, settleSuggestRun } from "./suggest-run";

const ownIcp = (userId: string, id: string) => and(eq(icps.userId, userId), eq(icps.id, id));
const ownActive = (userId: string) => and(eq(icps.userId, userId), eq(icps.status, "active"));
const ownProfile = (userId: string) => eq(businessProfiles.userId, userId);

const notFound = () => new TRPCError({ code: "NOT_FOUND", message: "errors.icps.notFound" });

const icpColumns = {
  id: true,
  name: true,
  sectors: true,
  cities: true,
  radiusKm: true,
  targetSize: true,
  signals: true,
  excludes: true,
  status: true,
  origin: true,
  rationale: true,
  createdAt: true,
  updatedAt: true,
} as const;

// the same columns for select and returning, so every read of a profile has one shape
const icpFields = {
  id: icps.id,
  name: icps.name,
  sectors: icps.sectors,
  cities: icps.cities,
  radiusKm: icps.radiusKm,
  targetSize: icps.targetSize,
  signals: icps.signals,
  excludes: icps.excludes,
  status: icps.status,
  origin: icps.origin,
  rationale: icps.rationale,
  createdAt: icps.createdAt,
  updatedAt: icps.updatedAt,
};

const suggestStateFields = {
  status: businessProfiles.icpSuggestStatus,
  runId: businessProfiles.icpSuggestRunId,
  updatedAt: businessProfiles.updatedAt,
  confirmedAt: businessProfiles.confirmedAt,
  day: businessProfiles.icpSuggestDay,
  count: businessProfiles.icpSuggestCount,
};

// one statement is one snapshot: the task swaps rows and status in one batch, so status and items always agree
const readSuggestions = async (userId: string) =>
  mapSuggestionRows(
    await db
      .select({ profile: suggestStateFields, icp: icpFields })
      .from(businessProfiles)
      .leftJoin(icps, and(eq(icps.userId, businessProfiles.userId), eq(icps.status, "suggested")))
      .where(ownProfile(userId))
      .orderBy(asc(icps.createdAt), asc(icps.id)),
  );

// the list has no pagination, so the number of profiles is capped instead
const assertUnderCap = async (userId: string) => {
  const [row] = await db.select({ total: count() }).from(icps).where(ownActive(userId));
  if ((row?.total ?? 0) >= ICP_LIMITS.perUser) {
    throw new TRPCError({ code: "FORBIDDEN", message: "errors.icps.limitReached" });
  }
};

export const icpsRouter = createTRPCRouter({
  getMany: protectedProcedure.query(async ({ ctx }) => {
    const items = await db.query.icps.findMany({
      where: ownActive(ctx.auth.user.id),
      columns: icpColumns,
      orderBy: [desc(icps.updatedAt), desc(icps.id)],
    });
    return { items, total: items.length };
  }),

  getOne: protectedProcedure.input(icpIdSchema).query(async ({ ctx, input }) => {
    // another user's id reads as missing, never as forbidden
    const row = await db.query.icps.findFirst({ where: ownIcp(ctx.auth.user.id, input.id), columns: icpColumns });
    return row ?? null;
  }),

  getOptions: protectedProcedure.query(({ ctx }) =>
    db.query.icps.findMany({
      where: ownActive(ctx.auth.user.id),
      columns: { id: true, name: true },
      orderBy: [asc(icps.name)],
    }),
  ),

  create: protectedProcedure.input(icpFormSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    await assertUnderCap(userId);
    const [row] = await db
      .insert(icps)
      .values({ ...toIcpRow(input), userId, status: "active", origin: "manual" })
      .returning({ id: icps.id });
    if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "errors.generic" });
    return row;
  }),

  update: protectedProcedure.input(icpUpdateSchema).mutation(async ({ ctx, input }) => {
    const { id, ...values } = input;
    const [row] = await db
      .update(icps)
      .set(toIcpRow(values))
      .where(ownIcp(ctx.auth.user.id, id))
      .returning(icpFields);
    if (!row) throw notFound();
    return row;
  }),

  remove: protectedProcedure.input(icpIdSchema).mutation(async ({ ctx, input }) => {
    const [row] = await db.delete(icps).where(ownIcp(ctx.auth.user.id, input.id)).returning({ id: icps.id });
    if (!row) throw notFound();
    return row;
  }),

  getSuggestions: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const now = new Date();
    let { profile, items } = await readSuggestions(userId);
    // a run that looks stale is settled first, then read again so the items match the new status
    if (profile?.status === "running" && (await settleSuggestRun(userId, profile, now)) !== "running") {
      ({ profile, items } = await readSuggestions(userId));
    }
    if (!profile) {
      return { status: "idle" as const, hasProfile: false, items, remainingToday: DAILY_ICP_SUGGEST_CAP_PER_USER, runningSince: null };
    }
    const status = resolveSuggestStatus(profile, now);
    return {
      status,
      hasProfile: !!profile.confirmedAt,
      items,
      remainingToday: suggestsLeftToday(profile, moroccoDay(now)),
      runningSince: status === "running" ? profile.updatedAt : null,
    };
  }),

  suggest: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const now = new Date();
    const today = moroccoDay(now);
    const profile = await db.query.businessProfiles.findFirst({
      where: ownProfile(userId),
      columns: { confirmedAt: true, icpSuggestStatus: true, icpSuggestRunId: true, updatedAt: true },
    });
    if (!profile?.confirmedAt) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "errors.icps.profileMissing" });
    }

    // a live run is never taken over: Trigger.dev decides whether the old one is really gone
    if (profile.icpSuggestStatus === "running") {
      const row = { status: profile.icpSuggestStatus, runId: profile.icpSuggestRunId, updatedAt: profile.updatedAt };
      if ((await settleSuggestRun(userId, row, now)) === "running") {
        throw new TRPCError({ code: "CONFLICT", message: "errors.icps.alreadyRunning" });
      }
    }

    // one statement claims the slot and counts the attempt, so two clicks can't start two runs or pass the cap
    const [claimed] = await db
      .update(businessProfiles)
      .set({
        icpSuggestStatus: "running",
        icpSuggestRunId: null,
        icpSuggestDay: today,
        icpSuggestCount: sql`case when ${businessProfiles.icpSuggestDay} = ${today} then ${businessProfiles.icpSuggestCount} + 1 else 1 end`,
      })
      .where(
        and(
          ownProfile(userId),
          ne(businessProfiles.icpSuggestStatus, "running"),
          or(
            isNull(businessProfiles.icpSuggestDay),
            ne(businessProfiles.icpSuggestDay, today),
            lt(businessProfiles.icpSuggestCount, DAILY_ICP_SUGGEST_CAP_PER_USER),
          ),
        ),
      )
      .returning({ id: businessProfiles.id });

    if (!claimed) {
      const row = await db.query.businessProfiles.findFirst({
        where: ownProfile(userId),
        columns: { icpSuggestStatus: true, icpSuggestDay: true, icpSuggestCount: true },
      });
      const refusal = row
        ? getSuggestRefusal({ status: row.icpSuggestStatus, day: row.icpSuggestDay, count: row.icpSuggestCount }, today)
        : null;
      if (refusal === "dailyLimit") {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "errors.icps.dailyLimit" });
      }
      throw new TRPCError({ code: "CONFLICT", message: "errors.icps.alreadyRunning" });
    }

    let runId: string;
    try {
      // the ttl ends a run stuck in the queue as EXPIRED, so the row can't wait on it forever
      const handle = await tasks.trigger<typeof suggestIcpsTask>(SUGGEST_ICPS_TASK_ID, { userId }, { ttl: SUGGEST_RUN_TTL_S });
      runId = handle.id;
    } catch {
      await markSuggestFailed(userId, null);
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "errors.icps.suggestFailed" });
    }

    await db.update(businessProfiles).set({ icpSuggestRunId: runId }).where(sameRunningRun(userId, null));
    return { ok: true as const };
  }),

  acceptSuggestion: protectedProcedure.input(icpIdSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    await assertUnderCap(userId);
    const [row] = await db
      .update(icps)
      .set({ status: "active" })
      .where(and(ownIcp(userId, input.id), eq(icps.status, "suggested")))
      .returning({ id: icps.id });
    if (!row) throw notFound();
    return row;
  }),

  dismissSuggestion: protectedProcedure.input(icpIdSchema).mutation(async ({ ctx, input }) => {
    const [row] = await db
      .delete(icps)
      .where(and(ownIcp(ctx.auth.user.id, input.id), eq(icps.status, "suggested")))
      .returning({ id: icps.id });
    if (!row) throw notFound();
    return row;
  }),
});
