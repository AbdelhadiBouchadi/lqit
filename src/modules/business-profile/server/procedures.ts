import { auth as triggerAuth, runs, tasks } from "@trigger.dev/sdk";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull, lt, ne, or, sql } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles } from "@/database/schema";
import type { draftBusinessProfileTask } from "@/trigger/draft-business-profile";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import { DAILY_DRAFT_CAP_PER_USER, DRAFT_ERROR_KEYS, DRAFT_TASK_ID } from "../constants";
import { recomputeAiFields } from "../lib/ai-fields";
import { draftsLeftToday, getDraftRefusal, moroccoDay } from "../lib/draft-cap";
import { businessProfileFormSchema, draftFromUrlSchema } from "../schemas";

const ownedBy = (userId: string) => eq(businessProfiles.userId, userId);

const markStartFailed = (userId: string) =>
  db
    .update(businessProfiles)
    .set({
      draftStatus: "failed",
      draftError: DRAFT_ERROR_KEYS.failed,
      draftCount: sql`greatest(${businessProfiles.draftCount} - 1, 0)`,
    })
    .where(and(ownedBy(userId), eq(businessProfiles.draftStatus, "drafting")));

const liveToken = (runId: string) =>
  triggerAuth.createPublicToken({ scopes: { read: { runs: [runId] } }, expirationTime: "15m" });

export const businessProfileRouter = createTRPCRouter({
  get: protectedProcedure.query(async ({ ctx }) => {
    const row = await db.query.businessProfiles.findFirst({
      where: ownedBy(ctx.auth.user.id),
      columns: { userId: false, draftRunId: false },
    });
    if (!row) return null;
    const { draftDay, draftCount, ...profile } = row;
    return { ...profile, draftsLeftToday: draftsLeftToday({ draftDay, draftCount }, moroccoDay(new Date())) };
  }),

  draftFromUrl: protectedProcedure.input(draftFromUrlSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const today = moroccoDay(new Date());

    await db.insert(businessProfiles).values({ userId }).onConflictDoNothing({ target: businessProfiles.userId });

    // one statement claims the slot: no draft running, and under the cap or on a new Morocco day
    const [claimed] = await db
      .update(businessProfiles)
      .set({
        websiteUrl: input.websiteUrl,
        draftStatus: "drafting",
        draftError: null,
        draftRunId: null,
        draftDay: today,
        draftCount: sql`case when ${businessProfiles.draftDay} = ${today} then ${businessProfiles.draftCount} + 1 else 1 end`,
      })
      .where(
        and(
          ownedBy(userId),
          ne(businessProfiles.draftStatus, "drafting"),
          or(
            isNull(businessProfiles.draftDay),
            ne(businessProfiles.draftDay, today),
            lt(businessProfiles.draftCount, DAILY_DRAFT_CAP_PER_USER),
          ),
        ),
      )
      .returning({ id: businessProfiles.id });

    if (!claimed) {
      const row = await db.query.businessProfiles.findFirst({
        where: ownedBy(userId),
        columns: { draftStatus: true, draftDay: true, draftCount: true },
      });
      const refusal = row ? getDraftRefusal(row, today) : null;
      if (refusal === "dailyLimit") {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "errors.profile.dailyLimit" });
      }
      throw new TRPCError({ code: "CONFLICT", message: "errors.profile.drafting" });
    }

    let handle: Awaited<ReturnType<typeof tasks.trigger<typeof draftBusinessProfileTask>>>;
    try {
      handle = await tasks.trigger<typeof draftBusinessProfileTask>(DRAFT_TASK_ID, { userId });
    } catch {
      await markStartFailed(userId);
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "errors.profile.startFailed" });
    }

    await db.update(businessProfiles).set({ draftRunId: handle.id }).where(ownedBy(userId));
    return { runId: handle.id, publicAccessToken: handle.publicAccessToken };
  }),

  getLiveToken: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const row = await db.query.businessProfiles.findFirst({
      where: ownedBy(userId),
      columns: { draftStatus: true, draftRunId: true },
    });
    if (row?.draftStatus !== "drafting" || !row.draftRunId) return null;

    // a run that ended without writing its result (killed machine, lost update) would leave the screen waiting
    const run = await runs.retrieve(row.draftRunId).catch(() => null);
    if (run?.isCompleted) {
      await db
        .update(businessProfiles)
        .set({ draftStatus: "failed", draftError: DRAFT_ERROR_KEYS.failed })
        .where(and(ownedBy(userId), eq(businessProfiles.draftStatus, "drafting"), eq(businessProfiles.draftRunId, row.draftRunId)));
      return null;
    }

    return { runId: row.draftRunId, publicAccessToken: await liveToken(row.draftRunId) };
  }),

  update: protectedProcedure.input(businessProfileFormSchema).mutation(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const row = await db.query.businessProfiles.findFirst({ where: ownedBy(userId) });
    const now = new Date();

    if (!row) {
      await db
        .insert(businessProfiles)
        .values({ userId, ...input, aiFields: [], confirmedAt: now })
        .onConflictDoNothing({ target: businessProfiles.userId });
      return { ok: true as const };
    }

    await db
      .update(businessProfiles)
      .set({
        ...input,
        aiFields: recomputeAiFields(row.aiFields, row, input),
        confirmedAt: row.confirmedAt ?? now,
      })
      .where(ownedBy(userId));
    return { ok: true as const };
  }),

  startManual: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const [row] = await db
      .insert(businessProfiles)
      .values({ userId })
      .onConflictDoUpdate({
        target: businessProfiles.userId,
        set: { draftStatus: "idle", draftError: null, aiFields: [] },
        setWhere: ne(businessProfiles.draftStatus, "drafting"),
      })
      .returning({ id: businessProfiles.id });
    if (!row) throw new TRPCError({ code: "CONFLICT", message: "errors.profile.drafting" });
    return { ok: true as const };
  }),
});
