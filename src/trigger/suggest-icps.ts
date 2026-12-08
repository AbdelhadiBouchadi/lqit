import { logger, schemaTask } from "@trigger.dev/sdk";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/database";
import { businessProfiles, icps } from "@/database/schema";
import { suggestIcps } from "@/modules/agent/server/suggest-icps";
import { SUGGEST_ICPS_TASK_ID } from "@/modules/icps/constants";

import { aiQueue } from "./queues";

const stillRunning = (userId: string) =>
  and(eq(businessProfiles.userId, userId), eq(businessProfiles.icpSuggestStatus, "running"));

const markFailed = (userId: string) =>
  db.update(businessProfiles).set({ icpSuggestStatus: "failed" }).where(stillRunning(userId));

export const suggestIcpsTask = schemaTask({
  id: SUGGEST_ICPS_TASK_ID,
  schema: z.object({ userId: z.string().min(1) }),
  queue: aiQueue,
  maxDuration: 60,
  // a retry would spend another request of the daily model quota
  retry: { maxAttempts: 1 },
  run: async ({ userId }) => {
    const profile = await db.query.businessProfiles.findFirst({
      where: and(stillRunning(userId), isNotNull(businessProfiles.confirmedAt)),
      columns: { companyName: true, offer: true, currentCustomers: true, strengths: true, serviceArea: true },
    });
    if (!profile) {
      logger.warn("no confirmed profile waiting for suggestions", { userId });
      await markFailed(userId);
      return { status: "skipped" as const };
    }

    let result: Awaited<ReturnType<typeof suggestIcps>>;
    try {
      result = await suggestIcps({ profile, serviceArea: profile.serviceArea });
    } catch (error) {
      logger.error("suggestions failed", { error });
      await markFailed(userId);
      return { status: "failed" as const };
    }
    logger.info("suggestions done", {
      count: result.suggestions.length,
      provider: result.provider,
      fellBack: result.fellBack,
      usage: result.usage,
    });

    // nothing usable came back: keep the previous suggestions and let the user retry
    if (result.suggestions.length === 0) {
      await markFailed(userId);
      return { status: "empty" as const };
    }

    // one batch is one transaction on neon-http: the old suggestions never vanish without the new ones
    const rows = result.suggestions.map((suggestion) => ({ ...suggestion, userId, status: "suggested" as const, origin: "ai" as const }));
    await db.batch([
      db.delete(icps).where(and(eq(icps.userId, userId), eq(icps.status, "suggested"))),
      db.insert(icps).values(rows),
      db.update(businessProfiles).set({ icpSuggestStatus: "idle" }).where(stillRunning(userId)),
    ]);

    return { status: "ready" as const, count: rows.length, provider: result.provider };
  },
  // crashes and timeouts: the list must not poll forever
  onFailure: async ({ payload }) => {
    await markFailed(payload.userId);
  },
});
