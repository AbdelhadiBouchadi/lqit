import { logger, metadata, schemaTask } from "@trigger.dev/sdk";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/database";
import { leadSearches } from "@/database/schema";
import { env } from "@/env";
import { deepBudget } from "@/lib/deep-caps";
import { createPageFetcher } from "@/modules/agent/server/lib/fetch-page";
import { createPsiClient } from "@/modules/agent/server/lib/pagespeed";
import { getModelChain } from "@/modules/agent/server/models";
import { runLeadSearch } from "@/modules/agent/server/run-lead-search";
import { createOsmSource } from "@/modules/agent/server/sources/osm";
import { createOverturePlacesSource } from "@/modules/agent/server/sources/overture";
import { budgetBlock, remainingAnalyses } from "@/modules/deep-search/lib/budget";
import { DeepStartError, startDeepBatch } from "@/modules/deep-search/server/start-batch";
import { ACTIVE_STATUSES, LEAD_SEARCH_TASK_ID, RUN_MAX_DURATION_S, SEARCH_ERROR_KEYS } from "@/modules/lead-searches/constants";

import { warnMissingModelKeys } from "./model-keys";
import { searchQueue } from "./queues";

// the run step stores a short reason ("userCap"), read under searches.run.messages.deepSearchSkipped
const SKIP_REASONS = new Set(["noLeads", "userCap", "globalCap", "monthCap", "monthBudget", "startFailed"]);
const skipReason = (key: string) => {
  const reason = key.replace(/^errors\.deep\./, "");
  return SKIP_REASONS.has(reason) ? reason : "startFailed";
};

const payload = z.object({ searchId: z.string().min(1), userId: z.string().min(1) });

// crashes and timeouts: the row must not stay «En cours», and a failed search gives its attempt back
const markFailed = (searchId: string, userId: string) =>
  db
    .update(leadSearches)
    .set({ status: "failed", errorKey: SEARCH_ERROR_KEYS.failed, countsTowardCap: false, endedAt: new Date() })
    .where(and(eq(leadSearches.id, searchId), eq(leadSearches.userId, userId), inArray(leadSearches.status, [...ACTIVE_STATUSES])));

export const runLeadSearchTask = schemaTask({
  id: LEAD_SEARCH_TASK_ID,
  schema: payload,
  queue: searchQueue,
  machine: "micro",
  maxDuration: RUN_MAX_DURATION_S,
  // a retry would spend the free quotas a second time; the user relaunches instead
  retry: { maxAttempts: 1 },
  run: async ({ searchId, userId }) => {
    warnMissingModelKeys();
    let overpassRequests = 0;
    const outcome = await runLeadSearch(
      { searchId, userId },
      {
        overture: createOverturePlacesSource(userId),
        osm: createOsmSource({ onRequest: () => overpassRequests++ }),
        fetchPage: createPageFetcher(),
        probeLcp: createPsiClient(fetch, env.PAGESPEED_API_KEY),
        chains: { extract: getModelChain("extract"), score: getModelChain("score") },
        minConfidence: env.PLACES_MIN_CONFIDENCE,
        overpassRequests: () => overpassRequests,
        deepSearch: {
          remaining: async () => {
            const budget = await deepBudget(userId);
            const blocked = budgetBlock(budget);
            return { count: remainingAnalyses(budget), blockedBy: blocked ? skipReason(blocked) : null };
          },
          start: async (leadIds) => {
            try {
              const started = await startDeepBatch({ userId, searchId, leadIds, fromRun: true });
              return { batchId: started.batchId };
            } catch (error) {
              if (error instanceof DeepStartError) return { refused: skipReason(error.key) };
              throw error;
            }
          },
        },
        publish: ({ progress, counters, found }) => {
          metadata.set("progress", progress);
          metadata.set("counters", counters);
          metadata.set("found", found);
        },
        log: (message, data) => logger.info(message, data),
        warn: (message, data) => logger.warn(message, data),
      },
    );
    logger.info("search finished", { outcome, overpassRequests });
    return outcome;
  },
  onFailure: async ({ payload: { searchId, userId } }) => {
    await markFailed(searchId, userId);
  },
});
