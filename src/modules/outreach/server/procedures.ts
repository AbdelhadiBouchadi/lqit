import { tasks } from "@trigger.dev/sdk";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, ne, sql } from "drizzle-orm";

import { db } from "@/database";
import { businessProfiles, leads, outreachDrafts } from "@/database/schema";
import { assertNotDemo } from "@/lib/demo";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import type { draftOutreachTask } from "@/trigger/draft-outreach";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

import { DRAFT_OUTREACH_TASK_ID, DRAFT_RUN_TTL_S, OUTREACH_ERROR_KEYS } from "../constants";
import { draftsLeftToday } from "../lib/draft-cap";
import { draftIdSchema, draftRequestSchema, draftsByLeadSchema, draftUpdateSchema } from "../schemas";
import { claimDraftAttempt, claimedAtMatches, draftCap, failDraft, releaseDraftAttempt, settleLostDrafts } from "./draft-cap";

const ownDraft = (userId: string, id: string) => and(eq(outreachDrafts.userId, userId), eq(outreachDrafts.id, id));

const notFound = () => new TRPCError({ code: "NOT_FOUND", message: OUTREACH_ERROR_KEYS.notFound });

const draftColumns = {
  id: true,
  channel: true,
  language: true,
  subject: true,
  body: true,
  steps: true,
  signalIds: true,
  status: true,
  updatedAt: true,
} as const;

const readDrafts = (userId: string, leadId: string) =>
  db.query.outreachDrafts.findMany({
    where: and(eq(outreachDrafts.userId, userId), eq(outreachDrafts.leadId, leadId)),
    columns: draftColumns,
    orderBy: [asc(outreachDrafts.channel), asc(outreachDrafts.language)],
  });

export const outreachRouter = createTRPCRouter({
  getByLead: protectedProcedure.input(draftsByLeadSchema).query(async ({ ctx, input }) => {
    const userId = ctx.auth.user.id;
    const now = new Date();
    const lead = await db.query.leads.findFirst({ where: and(eq(leads.userId, userId), eq(leads.id, input.leadId)), columns: { id: true } });
    // settling first: a lost draft's refund shows in the count this same answer carries
    if (lead) await settleLostDrafts(userId, lead.id, now);
    const profile = await db.query.businessProfiles.findFirst({
      where: eq(businessProfiles.userId, userId),
      columns: { outreachDraftDay: true, outreachDraftCount: true },
    });
    const cap = draftCap();
    const remainingToday = draftsLeftToday(
      { day: profile?.outreachDraftDay ?? null, count: profile?.outreachDraftCount ?? 0 },
      moroccoDay(now),
      cap,
    );
    if (!lead) return { items: [], remainingToday, cap };
    return { items: await readDrafts(userId, lead.id), remainingToday, cap };
  }),

  draft: protectedProcedure.input(draftRequestSchema).mutation(async ({ ctx, input }) => {
    assertNotDemo(ctx.auth.user);
    const userId = ctx.auth.user.id;
    const now = new Date();
    const lead = await db.query.leads.findFirst({ where: and(eq(leads.userId, userId), eq(leads.id, input.leadId)), columns: { id: true } });
    if (!lead) throw new TRPCError({ code: "NOT_FOUND", message: "errors.leads.notFound" });

    if (!(await claimDraftAttempt(userId, now))) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: OUTREACH_ERROR_KEYS.dailyLimit });
    }

    // «Régénérer» rewrites the same row; one already being written is left alone. `now` is this generation's token
    let row: { id: string } | undefined;
    try {
      [row] = await db
        .insert(outreachDrafts)
        .values({ userId, leadId: lead.id, channel: input.channel, language: input.language, status: "drafting", updatedAt: now })
        .onConflictDoUpdate({
          target: [outreachDrafts.leadId, outreachDrafts.channel, outreachDrafts.language],
          set: { status: "drafting", triggerRunId: null, provider: null, updatedAt: now },
          setWhere: and(eq(outreachDrafts.userId, userId), ne(outreachDrafts.status, "drafting")),
        })
        .returning({ id: outreachDrafts.id });
    } catch (error) {
      // the lead was deleted since the read, say: no row holds the attempt
      await releaseDraftAttempt(userId, now);
      throw error;
    }
    if (!row) {
      await releaseDraftAttempt(userId, now);
      throw new TRPCError({ code: "CONFLICT", message: OUTREACH_ERROR_KEYS.drafting });
    }

    let runId: string;
    try {
      // the ttl ends a run stuck in the queue as EXPIRED; getByLead then settles the row
      const handle = await tasks.trigger<typeof draftOutreachTask>(
        DRAFT_OUTREACH_TASK_ID,
        { draftId: row.id, userId, claimedAt: now.toISOString() },
        { ttl: DRAFT_RUN_TTL_S },
      );
      runId = handle.id;
    } catch {
      await failDraft(userId, row.id, now);
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: OUTREACH_ERROR_KEYS.startFailed });
    }

    await db
      .update(outreachDrafts)
      .set({ triggerRunId: runId, updatedAt: sql`${outreachDrafts.updatedAt}` })
      .where(and(ownDraft(userId, row.id), eq(outreachDrafts.status, "drafting"), claimedAtMatches(now)));
    return { draftId: row.id, runId };
  }),

  update: protectedProcedure.input(draftUpdateSchema).mutation(async ({ ctx, input }) => {
    const { id, ...values } = input;
    const [row] = await db
      .update(outreachDrafts)
      .set(values)
      // a draft still being written would be overwritten by its run
      .where(and(ownDraft(ctx.auth.user.id, id), eq(outreachDrafts.status, "ready")))
      .returning({ id: outreachDrafts.id });
    if (!row) throw notFound();
    return row;
  }),

  remove: protectedProcedure.input(draftIdSchema).mutation(async ({ ctx, input }) => {
    const [row] = await db.delete(outreachDrafts).where(ownDraft(ctx.auth.user.id, input.id)).returning({ id: outreachDrafts.id });
    if (!row) throw notFound();
    return row;
  }),
});
