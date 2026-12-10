import { logger, schemaTask } from "@trigger.dev/sdk";
import { and, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/database";
import { businessProfiles, icps } from "@/database/schema";
import { AiQuotaError } from "@/modules/agent/server/lib/fallback";
import { suggestIcps } from "@/modules/agent/server/suggest-icps";
import { SUGGEST_ICPS_TASK_ID, SUGGEST_MAX_DURATION_S } from "@/modules/icps/constants";

import { warnMissingModelKeys } from "./model-keys";
import { aiQueue } from "./queues";

// a null run id is this run's own claim: the procedure stores the id only after the trigger call returns
const stillRunning = (userId: string, runId: string) =>
  and(
    eq(businessProfiles.userId, userId),
    eq(businessProfiles.icpSuggestStatus, "running"),
    or(eq(businessProfiles.icpSuggestRunId, runId), isNull(businessProfiles.icpSuggestRunId)),
  );

// the status guard matches once, so a failed run gives its daily attempt back once
const markFailed = (userId: string, runId: string) =>
  db
    .update(businessProfiles)
    .set({ icpSuggestStatus: "failed", icpSuggestCount: sql`greatest(${businessProfiles.icpSuggestCount} - 1, 0)` })
    .where(stillRunning(userId, runId));

export const suggestIcpsTask = schemaTask({
  id: SUGGEST_ICPS_TASK_ID,
  schema: z.object({ userId: z.string().min(1) }),
  queue: aiQueue,
  maxDuration: SUGGEST_MAX_DURATION_S,
  // a retry would spend another request of the daily model quota
  retry: { maxAttempts: 1 },
  run: async ({ userId }, { ctx }) => {
    warnMissingModelKeys();
    const runId = ctx.run.id;
    const profile = await db.query.businessProfiles.findFirst({
      where: and(stillRunning(userId, runId), isNotNull(businessProfiles.confirmedAt)),
      columns: { companyName: true, offer: true, currentCustomers: true, strengths: true, serviceArea: true },
    });
    if (!profile) {
      logger.warn("no confirmed profile waiting for suggestions", { userId });
      await markFailed(userId, runId);
      return { status: "skipped" as const };
    }

    let result: Awaited<ReturnType<typeof suggestIcps>>;
    try {
      result = await suggestIcps({ profile, serviceArea: profile.serviceArea });
    } catch (error) {
      logger.error("suggestions failed", { error, attempts: error instanceof AiQuotaError ? error.attempts : undefined });
      await markFailed(userId, runId);
      return { status: "failed" as const };
    }
    logger.info("suggestions done", {
      count: result.suggestions.length,
      provider: result.provider,
      failures: result.failures,
      usage: result.usage,
    });

    // nothing usable came back: keep the previous suggestions and let the user retry
    if (result.suggestions.length === 0) {
      await markFailed(userId, runId);
      return { status: "empty" as const };
    }

    // one batch is one transaction on neon-http: the old suggestions never vanish without the new ones
    const rows = result.suggestions.map((suggestion) => ({ ...suggestion, userId, status: "suggested" as const, origin: "ai" as const }));
    await db.batch([
      db.delete(icps).where(and(eq(icps.userId, userId), eq(icps.status, "suggested"))),
      db.insert(icps).values(rows),
      db.update(businessProfiles).set({ icpSuggestStatus: "idle" }).where(stillRunning(userId, runId)),
    ]);

    return { status: "ready" as const, count: rows.length, provider: result.provider };
  },
  // crashes and timeouts: the list must not poll forever
  onFailure: async ({ payload, ctx }) => {
    await markFailed(payload.userId, ctx.run.id);
  },
});
