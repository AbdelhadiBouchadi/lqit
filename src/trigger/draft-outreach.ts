import { logger, schemaTask } from "@trigger.dev/sdk";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/database";
import { businessProfiles, leadEvents, leadEvidence, leads, outreachDrafts } from "@/database/schema";
import { DraftRejectedError, describeSignal, draftOutreach } from "@/modules/agent/server/draft-outreach";
import { AiQuotaError } from "@/modules/agent/server/lib/fallback";
import { EVIDENCE_EXCERPT_MAX } from "@/modules/leads/constants";
import { compareSignals } from "@/modules/leads/lib/signal-grade";
import { DRAFT_MAX_DURATION_S, DRAFT_OUTREACH_TASK_ID } from "@/modules/outreach/constants";
import { claimedAtMatches, failDraft } from "@/modules/outreach/server/draft-cap";

import { warnMissingModelKeys } from "./model-keys";
import { aiQueue } from "./queues";

const EVIDENCE_FOR_MODEL = 4;

export const draftOutreachTask = schemaTask({
  id: DRAFT_OUTREACH_TASK_ID,
  // claimedAt names the generation this run writes: an older run can't settle a newer one
  schema: z.object({ draftId: z.string().min(1), userId: z.string().min(1), claimedAt: z.iso.datetime() }),
  queue: aiQueue,
  maxDuration: DRAFT_MAX_DURATION_S,
  // a retry would spend another request of the daily model quota
  retry: { maxAttempts: 1 },
  run: async ({ draftId, userId, claimedAt: claimedAtIso }) => {
    warnMissingModelKeys();
    const claimedAt = new Date(claimedAtIso);
    const thisGeneration = and(
      eq(outreachDrafts.id, draftId),
      eq(outreachDrafts.userId, userId),
      eq(outreachDrafts.status, "drafting"),
      claimedAtMatches(claimedAt),
    );
    const draft = await db.query.outreachDrafts.findFirst({
      where: thisGeneration,
      columns: { id: true, leadId: true, channel: true, language: true },
    });
    if (!draft) {
      logger.warn("no draft waiting", { draftId });
      return { status: "skipped" as const };
    }

    const [lead, profile] = await Promise.all([
      db.query.leads.findFirst({
        where: and(eq(leads.id, draft.leadId), eq(leads.userId, userId)),
        columns: { companyName: true, category: true, locality: true, cityKey: true },
        with: {
          signals: { columns: { id: true, kind: true, points: true, params: true, url: true } },
          evidence: {
            columns: { signalId: true, url: true, excerpt: true },
            orderBy: desc(leadEvidence.fetchedAt),
            limit: EVIDENCE_FOR_MODEL,
          },
        },
      }),
      db.query.businessProfiles.findFirst({
        where: eq(businessProfiles.userId, userId),
        columns: { companyName: true, websiteUrl: true, offer: true, strengths: true },
      }),
    ]);
    if (!lead) {
      await failDraft(userId, draftId, claimedAt);
      return { status: "skipped" as const };
    }

    const signals = [...lead.signals].sort(compareSignals);
    let result: Awaited<ReturnType<typeof draftOutreach>>;
    try {
      result = await draftOutreach({
        input: {
          channel: draft.channel,
          language: draft.language,
          sender: { companyName: profile?.companyName ?? null, website: profile?.websiteUrl ?? null, offer: profile?.offer ?? null, strengths: profile?.strengths ?? [] },
          lead: { companyName: lead.companyName, category: lead.category, place: lead.locality ?? lead.cityKey },
          signals: signals.map((signal) => ({ id: signal.id, description: describeSignal(signal.kind, signal.params, signal.url) })),
          evidence: lead.evidence.map((item) => ({ ...item, excerpt: item.excerpt.slice(0, EVIDENCE_EXCERPT_MAX) })),
        },
      });
    } catch (error) {
      logger.error("draft failed", {
        error,
        attempts: error instanceof AiQuotaError ? error.attempts : undefined,
        rejected: error instanceof DraftRejectedError ? error.message : undefined,
      });
      await failDraft(userId, draftId, claimedAt);
      return { status: "failed" as const };
    }

    const [saved] = await db
      .update(outreachDrafts)
      .set({ ...result.draft, status: "ready", provider: result.provider })
      .where(thisGeneration)
      .returning({ id: outreachDrafts.id });
    // settled as lost while the model was answering, or regenerated since: that attempt was already given back
    if (!saved) return { status: "skipped" as const };

    await db.insert(leadEvents).values({
      userId,
      leadId: draft.leadId,
      type: "draft_created",
      params: { channel: draft.channel, language: draft.language },
    });
    logger.info("draft ready", { provider: result.provider, failures: result.failures, usage: result.usage });
    return { status: "ready" as const, provider: result.provider };
  },
  // crashes and timeouts: the sheet must not wait forever
  onFailure: async ({ payload }) => {
    await failDraft(payload.userId, payload.draftId, new Date(payload.claimedAt));
  },
});
