import { logger, metadata, schemaTask } from "@trigger.dev/sdk";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/database";
import { businessProfiles } from "@/database/schema";
import { draftBusinessProfile } from "@/modules/agent/server/draft-profile";
import { modelBudgetMs } from "@/modules/agent/server/generate";
import { AiQuotaError } from "@/modules/agent/server/lib/fallback";
import { createPageFetcher, type FetchPageResult } from "@/modules/agent/server/lib/fetch-page";
import { pickPages } from "@/modules/agent/server/lib/pick-pages";
import {
  DRAFT_ERROR_KEYS,
  DRAFT_TASK_ID,
  type DraftErrorKey,
  MAX_DRAFT_PAGES,
  PROFILE_DRAFT_MAX_DURATION_S,
} from "@/modules/business-profile/constants";
import { mergeDraft } from "@/modules/business-profile/lib/ai-fields";
import type { DraftProgressPage } from "@/modules/business-profile/lib/draft-progress";

import { warnMissingModelKeys } from "./model-keys";
import { aiQueue } from "./queues";

// below this the site is mostly images or a js app we can't read, and the model would invent the rest
const MIN_TOTAL_CHARS = 200;

class DraftFailure extends Error {
  constructor(
    readonly key: DraftErrorKey,
    readonly beforeModel: boolean,
  ) {
    super(key);
    this.name = "DraftFailure";
  }
}

const FAILURE_KEYS: Record<Exclude<FetchPageResult, { ok: true }>["reason"], DraftErrorKey> = {
  blocked: DRAFT_ERROR_KEYS.unreachable,
  unreachable: DRAFT_ERROR_KEYS.unreachable,
  httpError: DRAFT_ERROR_KEYS.unreachable,
  timeout: DRAFT_ERROR_KEYS.timeout,
  tooLarge: DRAFT_ERROR_KEYS.tooLarge,
  notHtml: DRAFT_ERROR_KEYS.notHtml,
  robotsBlocked: DRAFT_ERROR_KEYS.robotsBlocked,
};

const stillDrafting = (userId: string) =>
  and(eq(businessProfiles.userId, userId), eq(businessProfiles.draftStatus, "drafting"));

// a run that never reached the model gives its attempt back to the daily cap
const markFailed = async (userId: string, key: DraftErrorKey, giveBack: boolean) => {
  await db
    .update(businessProfiles)
    .set({
      draftStatus: "failed",
      draftError: key,
      ...(giveBack ? { draftCount: sql`greatest(${businessProfiles.draftCount} - 1, 0)` } : {}),
    })
    .where(stillDrafting(userId));
};

const pathOf = (href: string) => new URL(href).pathname;

export const draftBusinessProfileTask = schemaTask({
  id: DRAFT_TASK_ID,
  schema: z.object({ userId: z.string().min(1) }),
  queue: aiQueue,
  maxDuration: PROFILE_DRAFT_MAX_DURATION_S,
  // a retry would spend another request of the daily model quota
  retry: { maxAttempts: 1 },
  run: async ({ userId }) => {
    const startedAt = Date.now();
    warnMissingModelKeys();
    const profile = await db.query.businessProfiles.findFirst({
      where: stillDrafting(userId),
      columns: { websiteUrl: true },
    });
    if (!profile?.websiteUrl) {
      logger.warn("no profile waiting for a draft", { userId });
      return { status: "skipped" as const };
    }

    metadata.set("pages", []).set("current", "/").set("stage", "reading");

    try {
      const fetchPage = createPageFetcher();
      const read: { url: string; text: string; fetchedAt: string }[] = [];

      const readOne = async (href: string) => {
        const started = Date.now();
        metadata.set("current", pathOf(href));
        const result = await fetchPage(href);
        if (result.ok) {
          read.push({ url: result.url, text: result.text, fetchedAt: new Date().toISOString() });
          const page: DraftProgressPage = { path: pathOf(result.url), ms: Date.now() - started };
          metadata.append("pages", page);
        }
        return result;
      };

      const home = await readOne(profile.websiteUrl);
      if (!home.ok) throw new DraftFailure(FAILURE_KEYS[home.reason], true);

      // one at a time: small sites fall over under parallel requests, and the reading screen lists them in order
      for (const href of pickPages(home.html, home.url, MAX_DRAFT_PAGES - 1)) {
        await readOne(href);
      }

      const pages = read.filter((page) => page.text.length > 0);
      if (pages.reduce((total, page) => total + page.text.length, 0) < MIN_TOTAL_CHARS) {
        throw new DraftFailure(DRAFT_ERROR_KEYS.noText, true);
      }

      metadata.set("current", null).set("stage", "drafting");
      let drafted: Awaited<ReturnType<typeof draftBusinessProfile>>;
      try {
        // the pages were read on the same clock: the models get what's left of the run
        drafted = await draftBusinessProfile({
          pages: pages.map(({ url, text }) => ({ url, text })),
          budgetMs: modelBudgetMs(PROFILE_DRAFT_MAX_DURATION_S, Date.now() - startedAt),
        });
      } catch (error) {
        logger.error("draft failed", { error, attempts: error instanceof AiQuotaError ? error.attempts : undefined });
        throw new DraftFailure(error instanceof AiQuotaError ? DRAFT_ERROR_KEYS.aiQuota : DRAFT_ERROR_KEYS.failed, false);
      }
      logger.info("draft done", { provider: drafted.provider, failures: drafted.failures, usage: drafted.usage });

      // read again: the user may have edited the form while the pages loaded
      const current = await db.query.businessProfiles.findFirst({ where: stillDrafting(userId) });
      if (!current) return { status: "superseded" as const };

      const { values, aiFields } = mergeDraft(current, current.aiFields, drafted.profile);
      const sourcePages = read.map((page) => ({
        url: page.url,
        excerpt: drafted.profile.evidence.find((item) => item.url === page.url)?.excerpt ?? null,
        fetchedAt: page.fetchedAt,
      }));

      await db
        .update(businessProfiles)
        .set({
          companyName: values.companyName,
          offer: values.offer,
          currentCustomers: values.currentCustomers,
          strengths: [...values.strengths],
          serviceArea: [...values.serviceArea],
          aiFields,
          sourcePages,
          draftStatus: "ready",
          draftError: null,
          draftedAt: new Date(),
        })
        .where(stillDrafting(userId));

      return { status: "ready" as const, pages: read.length, provider: drafted.provider, fellBack: drafted.fellBack };
    } catch (error) {
      if (!(error instanceof DraftFailure)) throw error;
      await markFailed(userId, error.key, error.beforeModel);
      return { status: "failed" as const, error: error.key };
    }
  },
  // crashes, timeouts and database errors: the row must not stay «drafting» forever
  onFailure: async ({ payload }) => {
    await markFailed(payload.userId, DRAFT_ERROR_KEYS.failed, false);
  },
});
