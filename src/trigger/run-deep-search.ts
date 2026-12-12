import { logger, metadata, schemaTask } from "@trigger.dev/sdk";
import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/database";
import { deepAnalyses } from "@/database/schema";
import { env } from "@/env";
import { deleteExtension, releaseSession } from "@/lib/browserbase";
import { settleSql } from "@/lib/quota";
import { createBrowserDriver } from "@/modules/agent/server/deep/browser";
import { createConfirmStatus } from "@/modules/agent/server/deep/confirm-status";
import { runDeepSearch } from "@/modules/agent/server/deep/run-deep-search";
import { createDeepStore } from "@/modules/agent/server/deep/store";
import { createPageFetcher } from "@/modules/agent/server/lib/fetch-page";
import { getModelChain } from "@/modules/agent/server/models";
import { ACTIVE_DEEP_STATUSES, DEEP_ERROR_KEYS, DEEP_MAX_DURATION_S, DEEP_TASK_ID, QUOTA_KEYS } from "@/modules/deep-search/constants";
import { runDeepSearchPayload } from "@/modules/deep-search/schemas";

import { warnMissingModelKeys } from "./model-keys";
import { browserQueue } from "./queues";

// a plain timer, never wait.for: a checkpoint would drop the browser connection mid-session
const abortableSleep = (signal: AbortSignal) => (ms: number) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });

// crashes and timeouts: no row stays «En cours», the browser is let go and failed analyses give their unit back.
// The give-back is the same statement as the move, so a second call finds no active row and gives nothing
const markFailed = async (batchId: string, userId: string) => {
  const moved = db
    .update(deepAnalyses)
    .set({ status: "failed", errorKey: DEEP_ERROR_KEYS.failed, countsTowardCap: false, control: "agent", pauseReason: null, endedAt: new Date() })
    .where(and(eq(deepAnalyses.batchId, batchId), eq(deepAnalyses.userId, userId), inArray(deepAnalyses.status, [...ACTIVE_DEEP_STATUSES])))
    .returning({ sessionId: deepAnalyses.browserbaseSessionId, createdAt: deepAnalyses.createdAt });
  const result = await db.execute<{ browserbase_session_id: string | null }>(settleSql({ key: QUOTA_KEYS.deepSearch, moved }));
  for (const row of result.rows) if (row.browserbase_session_id) await releaseSession(row.browserbase_session_id).catch(() => undefined);
};

export const runDeepSearchTask = schemaTask({
  id: DEEP_TASK_ID,
  schema: runDeepSearchPayload,
  queue: browserQueue,
  machine: "micro",
  maxDuration: DEEP_MAX_DURATION_S,
  // a retry would open a second paid-for-by-quota browser; the user relaunches instead
  retry: { maxAttempts: 1 },
  run: async ({ batchId, userId }, { signal }) => {
    if (!env.BROWSERBASE_API_KEY) {
      logger.warn("BROWSERBASE_API_KEY is missing: the deep search cannot open a browser");
      await markFailed(batchId, userId);
      return { outcomes: [] };
    }
    warnMissingModelKeys();
    const driver = createBrowserDriver({
      apiKey: env.BROWSERBASE_API_KEY,
      projectId: env.BROWSERBASE_PROJECT_ID,
      onExtensionUploaded: (extensionId) => metadata.set("extensionId", extensionId),
    });
    try {
      const result = await runDeepSearch(
        { batchId, userId },
        {
          store: createDeepStore({ warn: (message, data) => logger.warn(message, data) }),
          driver,
          confirmStatus: createConfirmStatus(createPageFetcher()),
          chain: getModelChain("browse"),
          sessionSeconds: env.DEEP_SESSION_SECONDS,
          browserSecondsCap: env.BROWSER_SECONDS_MONTHLY_CAP,
          sleep: abortableSleep(signal),
          isCanceled: () => signal.aborted,
          publish: ({ journal, findings, current, queue }) => {
            metadata.set("journal", journal);
            metadata.set("findings", findings);
            metadata.set("current", current);
            metadata.set("queue", queue);
          },
          log: (message, data) => logger.info(message, data),
          warn: (message, data) => logger.warn(message, data),
        },
      );
      logger.info("deep search finished", { outcomes: result.outcomes });
      return result;
    } finally {
      await driver.cleanup().catch((error) => logger.warn("extension cleanup failed", { error: String(error) }));
    }
  },
  onFailure: async ({ payload: { batchId, userId } }) => {
    await markFailed(batchId, userId);
    const extensionId = metadata.get("extensionId");
    if (typeof extensionId === "string") await deleteExtension(extensionId).catch(() => undefined);
  },
});
