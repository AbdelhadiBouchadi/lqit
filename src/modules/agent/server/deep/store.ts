import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";

import { db } from "@/database";
import { deepAnalyses, leadEvents, leadEvidence, leads, leadSignals } from "@/database/schema";
import { addQuota, claimQuota, releaseQuota, settleSql } from "@/lib/quota";
import { safeExternalUrl } from "@/lib/safe-url";
import type { NeedSignalKey } from "@/modules/icps/constants";
import {
  ACTIVE_DEEP_STATUSES,
  DEEP_STEPS_MAX,
  type DeepControl,
  type DeepFindingKey,
  type DeepPauseReason,
  type DeepStatus,
  findingSignal,
  QUOTA_KEYS,
  type QuotaKey,
} from "@/modules/deep-search/constants";
import type { DeepStep } from "@/modules/deep-search/schemas";
import { EVIDENCE_EXCERPT_MAX } from "@/modules/leads/constants";
import type { SignalParams, SocialLink } from "@/modules/leads/schemas";

import { cleanText } from "../lib/clean-text";
import { type ExistingSignal, keepVerified, type ScoredFindings } from "./findings";

export interface BatchAnalysis {
  id: string;
  leadId: string;
  position: number;
  status: DeepStatus;
}

export interface AnalysisLead {
  id: string;
  companyName: string;
  category: string | null;
  website: string | null;
  domain: string | null;
  socialLinks: SocialLink[];
  phones: string[];
  cityKey: string | null;
  fitScore: number;
  needScore: number;
  score: number;
  wantedSignals: NeedSignalKey[];
  signals: (ExistingSignal & { points: number })[];
}

export interface ControlState {
  status: DeepStatus;
  control: DeepControl;
  pauseReason: DeepPauseReason | null;
  skipRequested: boolean;
  steps: DeepStep[];
}

export interface EvidenceToSave {
  key: DeepFindingKey;
  url: string;
  excerpt: string;
  highlight: string | null;
  screenshot: Buffer | null;
}

export type AnalysisPatch = Partial<
  Pick<
    typeof deepAnalyses.$inferInsert,
    | "status"
    | "control"
    | "pauseReason"
    | "skipRequested"
    | "browserbaseSessionId"
    | "scoreBefore"
    | "scoreAfter"
    | "browserSeconds"
    | "pagesVisited"
    | "aiRequests"
    | "countsTowardCap"
    | "startedAt"
    | "endedAt"
    | "errorKey"
  >
>;

export type UsagePatch = Pick<AnalysisPatch, "browserSeconds" | "pagesVisited" | "aiRequests" | "endedAt" | "scoreAfter">;

// everything the deep search reads or writes; the task test swaps in an in-memory copy
export interface DeepStore {
  loadBatch: (batchId: string, userId: string) => Promise<BatchAnalysis[]>;
  loadLead: (leadId: string, userId: string) => Promise<AnalysisLead | null>;
  // only while the analysis is still active: a row the user stopped is never written again
  update: (analysisId: string, userId: string, patch: AnalysisPatch) => Promise<boolean>;
  // the row moves to failed and gives its unit back in one statement; false when the user had already stopped it
  fail: (analysisId: string, userId: string, patch: Omit<AnalysisPatch, "status" | "countsTowardCap">) => Promise<boolean>;
  appendStep: (analysisId: string, userId: string, step: DeepStep) => Promise<DeepStep[]>;
  // the usage of a run the user stopped: its status is already final, its counters are not
  recordUsage: (analysisId: string, userId: string, usage: UsagePatch) => Promise<void>;
  readControl: (analysisId: string, userId: string) => Promise<ControlState | null>;
  saveResult: (input: {
    userId: string;
    analysisId: string;
    lead: AnalysisLead;
    scored: ScoredFindings;
    findingKeys: readonly DeepFindingKey[];
    evidence: readonly EvidenceToSave[];
  }) => Promise<{ scoreAfter: number }>;
  // at: the instant the caller settles against later, so the claim and its settle share one Morocco day
  claimQuota: (key: QuotaKey, caps: { amount?: number; monthlyCap?: number; dailyCap?: number }, at: Date) => Promise<boolean>;
  releaseQuota: (key: QuotaKey, day: string, amount?: number) => Promise<void>;
  addQuota: (key: QuotaKey, day: string, amount: number) => Promise<void>;
}

const own = (analysisId: string, userId: string) => and(eq(deepAnalyses.id, analysisId), eq(deepAnalyses.userId, userId));
const active = (analysisId: string, userId: string) => and(own(analysisId, userId), inArray(deepAnalyses.status, [...ACTIVE_DEEP_STATUSES]));

interface SaveInput {
  userId: string;
  analysisId: string;
  lead: AnalysisLead;
  scored: ScoredFindings;
  evidence: readonly EvidenceToSave[];
  now: Date;
}

// in order: new signals, changed points, evidence, the lead's score. The lead update is always there, so the tuple is never empty
export const saveResultBatch = (database: Pick<typeof db, "insert" | "update">, { userId, analysisId, lead, scored, evidence, now }: SaveInput) => {
  const queries: BatchItem<"pg">[] = [];
  if (scored.added.length) {
    queries.push(
      database
        .insert(leadSignals)
        .values(
          scored.added.map((signal) => ({
            userId,
            leadId: lead.id,
            kind: signal.kind,
            points: scored.points[signal.kind] ?? 0,
            sourceKind: "deep_search" as const,
            params: signal.params as SignalParams,
            summaryKey: `signals.summary.deep.${signal.key}`,
            summaryParams: {},
            url: safeExternalUrl(evidence.find((item) => item.key === signal.key)?.url ?? null),
            detectedAt: now,
          })),
        )
        .onConflictDoNothing(),
    );
  }
  // the new kinds can change what an existing signal adds («Sans site» and «Site en panne» don't add up)
  for (const signal of lead.signals) {
    const points = scored.points[signal.kind] ?? 0;
    if (points !== signal.points) queries.push(database.update(leadSignals).set({ points }).where(and(eq(leadSignals.id, signal.id), eq(leadSignals.userId, userId))));
  }
  // a «déjà compté» finding joins the signal the lead had; a new kind's id isn't known yet, so it is read in the same transaction,
  // the deep search's own row first, or the one a concurrent analysis won the conflict with
  const signalIdOf = (key: DeepFindingKey) => {
    const kind = findingSignal(key);
    if (!kind) return null;
    const existing = lead.signals.find((signal) => signal.kind === kind);
    if (existing) return existing.id;
    if (!scored.added.some((signal) => signal.kind === kind)) return null;
    return sql<string>`(select id from lead_signals where lead_id = ${lead.id} and user_id = ${userId} and kind = ${kind} order by (source_kind = 'deep_search') desc limit 1)`;
  };
  if (evidence.length) {
    queries.push(
      database.insert(leadEvidence).values(
        evidence.map((item) => ({
          userId,
          leadId: lead.id,
          signalId: signalIdOf(item.key),
          url: item.url,
          excerpt: cleanText(item.excerpt).slice(0, EVIDENCE_EXCERPT_MAX),
          highlight: item.highlight,
          fetchedAt: now,
          screenshot: item.screenshot,
          findingKey: item.key,
          deepAnalysisId: analysisId,
        })),
      ),
    );
  }
  const leadUpdate = database
    .update(leads)
    .set({ needScore: scored.needAfter, score: lead.fitScore + scored.needAfter })
    .where(and(eq(leads.id, lead.id), eq(leads.userId, userId)));
  const batch: BatchItem<"pg">[] = [...queries, leadUpdate];
  return batch as [BatchItem<"pg">, ...BatchItem<"pg">[]];
};

export const createDeepStore = ({ warn = () => {} }: { warn?: (message: string, data?: Record<string, unknown>) => void } = {}): DeepStore => ({
  loadBatch: async (batchId, userId) =>
    db
      .select({ id: deepAnalyses.id, leadId: deepAnalyses.leadId, position: deepAnalyses.position, status: deepAnalyses.status })
      .from(deepAnalyses)
      .where(and(eq(deepAnalyses.batchId, batchId), eq(deepAnalyses.userId, userId)))
      .orderBy(asc(deepAnalyses.position)),

  loadLead: async (leadId, userId) => {
    const row = await db.query.leads.findFirst({
      where: and(eq(leads.id, leadId), eq(leads.userId, userId)),
      columns: { id: true, companyName: true, category: true, website: true, domain: true, socialLinks: true, phones: true, cityKey: true, fitScore: true, needScore: true, score: true },
      with: {
        signals: { columns: { id: true, kind: true, params: true, points: true } },
        search: { columns: { icpSnapshot: true } },
      },
    });
    if (!row) return null;
    const { search, ...lead } = row;
    return { ...lead, wantedSignals: search?.icpSnapshot.wantedSignals ?? [] };
  },

  update: async (analysisId, userId, patch) => {
    const rows = await db.update(deepAnalyses).set(patch).where(active(analysisId, userId)).returning({ id: deepAnalyses.id });
    return rows.length > 0;
  },

  fail: async (analysisId, userId, patch) => {
    const moved = db
      .update(deepAnalyses)
      .set({ ...patch, status: "failed", countsTowardCap: false })
      .where(active(analysisId, userId))
      .returning({ createdAt: deepAnalyses.createdAt });
    const result = await db.execute(settleSql({ key: QUOTA_KEYS.deepSearch, moved }));
    return result.rows.length > 0;
  },

  // appended in sql: the take-over procedures write to the same journal while the task runs
  appendStep: async (analysisId, userId, step) => {
    const [row] = await db
      .update(deepAnalyses)
      .set({
        steps: sql`case when jsonb_array_length(${deepAnalyses.steps}) >= ${DEEP_STEPS_MAX} then ${deepAnalyses.steps} else ${deepAnalyses.steps} || ${JSON.stringify([step])}::jsonb end`,
      })
      .where(own(analysisId, userId))
      .returning({ steps: deepAnalyses.steps });
    return row?.steps ?? [];
  },

  recordUsage: async (analysisId, userId, { browserSeconds, pagesVisited, aiRequests, endedAt, scoreAfter }) => {
    await db
      .update(deepAnalyses)
      .set({ browserSeconds, pagesVisited, aiRequests, scoreAfter, endedAt: sql`coalesce(${deepAnalyses.endedAt}, ${endedAt})` })
      .where(own(analysisId, userId));
  },

  readControl: async (analysisId, userId) => {
    const row = await db.query.deepAnalyses.findFirst({
      where: own(analysisId, userId),
      columns: { status: true, control: true, pauseReason: true, skipRequested: true, steps: true },
    });
    return row ?? null;
  },

  saveResult: async ({ userId, analysisId, lead, ...input }) => {
    const { scored, evidence, dropped, findingKeys } = keepVerified({ lead, ...input });
    for (const key of dropped) warn("unverified deep finding dropped", { analysisId, key });
    if (findingKeys.length === 0) return { scoreAfter: lead.score };
    const scoreAfter = lead.fitScore + scored.needAfter;
    // one batch is one transaction on neon-http: signals, points, evidence and score land together or not at all
    await db.batch(saveResultBatch(db, { userId, analysisId, lead, scored, evidence, now: new Date() }));
    // the history line is written after the change it records; losing it must not lose the findings
    try {
      await db.insert(leadEvents).values({ userId, leadId: lead.id, type: "deep_search_done", params: { scoreBefore: lead.score, scoreAfter } });
    } catch {
      // the findings and the score are saved; a missing history line is acceptable
    }
    return { scoreAfter };
  },

  claimQuota: (key, caps, at) => claimQuota(key, caps, at),
  releaseQuota: (key, day, amount = 1) => releaseQuota(key, { day, amount }),
  addQuota: (key, day, amount) => addQuota(key, { day, amount }),
});
