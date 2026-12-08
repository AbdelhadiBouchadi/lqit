import { tasks } from "@trigger.dev/sdk";
import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, lt, ne, or } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles, icps } from "@/database/schema";
import type { suggestIcpsTask } from "@/trigger/suggest-icps";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import { ICP_LIMITS, SUGGEST_ICPS_TASK_ID } from "../constants";
import { effectiveSuggestStatus, suggestStaleCutoff } from "../lib/suggest-status";
import { icpFormSchema, icpIdSchema, icpUpdateSchema, toIcpRow } from "../schemas";

const ownIcp = (userId: string, id: string) => and(eq(icps.userId, userId), eq(icps.id, id));
const ownActive = (userId: string) => and(eq(icps.userId, userId), eq(icps.status, "active"));
const ownSuggested = (userId: string) => and(eq(icps.userId, userId), eq(icps.status, "suggested"));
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
      .returning({ id: icps.id });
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
    const [profile, items] = await Promise.all([
      db.query.businessProfiles.findFirst({
        where: ownProfile(userId),
        columns: { icpSuggestStatus: true, updatedAt: true, confirmedAt: true },
      }),
      db.query.icps.findMany({
        where: ownSuggested(userId),
        columns: icpColumns,
        orderBy: [asc(icps.createdAt), asc(icps.id)],
      }),
    ]);
    const status = profile
      ? effectiveSuggestStatus({ status: profile.icpSuggestStatus, updatedAt: profile.updatedAt }, new Date())
      : ("idle" as const);
    return { status, hasProfile: !!profile?.confirmedAt, items };
  }),

  suggest: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.auth.user.id;
    const profile = await db.query.businessProfiles.findFirst({
      where: ownProfile(userId),
      columns: { confirmedAt: true },
    });
    if (!profile?.confirmedAt) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "errors.icps.profileMissing" });
    }

    // one statement claims the slot, so two clicks can't start two runs; a stale claim is taken over
    const [claimed] = await db
      .update(businessProfiles)
      .set({ icpSuggestStatus: "running", icpSuggestRunId: null })
      .where(
        and(
          ownProfile(userId),
          or(ne(businessProfiles.icpSuggestStatus, "running"), lt(businessProfiles.updatedAt, suggestStaleCutoff(new Date()))),
        ),
      )
      .returning({ id: businessProfiles.id });
    if (!claimed) throw new TRPCError({ code: "CONFLICT", message: "errors.icps.suggesting" });

    let runId: string;
    try {
      const handle = await tasks.trigger<typeof suggestIcpsTask>(SUGGEST_ICPS_TASK_ID, { userId });
      runId = handle.id;
    } catch {
      await db
        .update(businessProfiles)
        .set({ icpSuggestStatus: "failed" })
        .where(and(ownProfile(userId), eq(businessProfiles.icpSuggestStatus, "running")));
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "errors.icps.suggestFailed" });
    }

    await db.update(businessProfiles).set({ icpSuggestRunId: runId }).where(ownProfile(userId));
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
