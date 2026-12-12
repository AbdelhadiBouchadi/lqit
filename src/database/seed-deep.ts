import { and, asc, desc, eq, isNotNull } from "drizzle-orm";

import { db } from "@/database";
import { scoreFindings } from "@/modules/agent/server/deep/findings";
import { moroccoDay } from "@/modules/business-profile/lib/draft-cap";
import { type DeepFindingKey, findingSignal, monthKey, QUOTA_KEYS } from "@/modules/deep-search/constants";
import type { DeepStep } from "@/modules/deep-search/schemas";
import type { NeedSignalKey } from "@/modules/icps/constants";

import { deepAnalyses, icps, leadEvents, leadEvidence, leads, leadSignals, quotaUsage } from "./schema";

const AT = (iso: string) => new Date(iso);

// a plain 320×200 jpeg, so the evidence card has a thumbnail without a real browser
const SCREENSHOT = Buffer.from(
  "/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCADIAUADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAEC/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AsgGVAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/2Q==",
  "base64",
);

const SEARCH_ID = "seed-search-nakhla-1";
const LATEST_BATCH = "seed-deep-batch-nakhla-2";
const EARLIER_BATCH = "seed-deep-batch-nakhla-1";

type SeedStep = Omit<DeepStep, "url">;
const step = (at: number, kind: DeepStep["kind"], messageKey: string, params: DeepStep["params"] = {}): SeedStep => ({ at, kind, messageKey, params });

interface SeedFinding {
  key: DeepFindingKey;
  path: string;
  excerpt: string;
  highlight: string;
  screenshot: boolean;
}

const PLANS: { findings: SeedFinding[]; steps: (host: string) => SeedStep[] }[] = [
  {
    findings: [
      {
        key: "booking_broken",
        path: "/reservation",
        excerpt: "404. Page introuvable. Retour à l’accueil",
        highlight: "Page introuvable",
        screenshot: true,
      },
    ],
    steps: (host) => [
      step(2, "navigate", "openSite", { host }),
      step(11, "check", "siteRead", { problem: "none" }),
      step(24, "navigate", "openLink", { label: "Réserver une table" }),
      step(31, "check", "siteRead", { problem: "not_found" }),
      step(32, "finding", "booking_broken", { points: 0, counted: false }),
      step(47, "navigate", "openLink", { label: "Contact" }),
      step(55, "check", "contactPaths", { phone: true, whatsapp: false, email: false }),
      // what the model reads stays a note to check, as a real run writes it
      step(56, "check", "noBookingSeen", { count: 2, toVerify: true }),
      step(71, "navigate", "searchSocial", { query: host }),
      step(84, "check", "socialNotFound"),
    ],
  },
  {
    findings: [],
    steps: (host) => [
      step(3, "navigate", "openSite", { host }),
      step(14, "check", "siteRead", { problem: "none" }),
      step(15, "pause", "cookie_wall"),
      step(40, "takeover", "takeover"),
      step(58, "handback", "handback"),
      step(66, "check", "contactPaths", { phone: false, whatsapp: true, email: false }),
      step(67, "check", "whatsappOnly", { toVerify: true }),
      step(80, "navigate", "openSocial", { network: "Instagram" }),
      step(93, "check", "socialRead", { activity: "active" }),
    ],
  },
];

// the design's done screen: one finished batch of two on the restaurants search, an earlier one that ran out of time,
// and the month's counters at «8 sur 20»
export const seedDeepSearch = async (userId: string) => {
  const candidates = await db.query.leads.findMany({
    where: and(eq(leads.userId, userId), eq(leads.searchId, SEARCH_ID), isNotNull(leads.website)),
    orderBy: [desc(leads.score), asc(leads.createdAt), asc(leads.id)],
    limit: 3,
    with: { signals: { columns: { id: true, kind: true, params: true, points: true } } },
  });
  const icp = await db.query.icps.findFirst({ where: and(eq(icps.userId, userId), eq(icps.id, candidates[0]?.icpId ?? "")) });
  const [first, second, third] = candidates;
  if (!first || !second || !third || !icp) return;

  const existing = await db.query.deepAnalyses.findFirst({ where: eq(deepAnalyses.batchId, LATEST_BATCH), columns: { id: true } });
  if (existing) return;

  const wanted = icp.wantedSignals as NeedSignalKey[];
  const startedAt = AT("2026-12-10T10:02:00Z");

  for (const [position, lead] of [first, second].entries()) {
    const plan = PLANS[position];
    if (!plan || !lead.website) continue;
    const site = new URL(lead.website);
    const analysisId = `seed-deep-nakhla-${position + 1}`;
    const scored = scoreFindings(
      lead.signals.map((signal) => ({ id: signal.id, kind: signal.kind, params: signal.params })),
      plan.findings,
      wanted,
    );
    const scoreAfter = plan.findings.length > 0 ? lead.fitScore + scored.needAfter : lead.score;
    const begin = new Date(startedAt.getTime() + position * 6 * 60_000);
    const seconds = position === 0 ? 96 : 104;
    const steps: DeepStep[] = [
      ...plan.steps(site.host).map((step) => {
        if (step.kind !== "finding") return step;
        const kind = findingSignal(step.messageKey as DeepFindingKey);
        const isNew = scored.added.some((signal) => signal.key === step.messageKey);
        return { ...step, params: { points: isNew && kind ? (scored.points[kind] ?? 0) : 0, counted: Boolean(kind) && !isNew } };
      }),
      { at: seconds, kind: "check", messageKey: "summary", params: { before: lead.score, after: scoreAfter } },
    ];

    await db.insert(deepAnalyses).values({
      id: analysisId,
      userId,
      leadId: lead.id,
      searchId: SEARCH_ID,
      batchId: LATEST_BATCH,
      position,
      status: "done",
      steps,
      scoreBefore: lead.score,
      scoreAfter,
      browserSeconds: seconds,
      pagesVisited: plan.findings.length + 2,
      aiRequests: 6 + position,
      startedAt: begin,
      endedAt: new Date(begin.getTime() + seconds * 1000),
      createdAt: startedAt,
    });

    // a plan without findings leaves the lead as it was: no signal, no evidence, no new score
    if (plan.findings.length === 0) continue;

    const added = scored.added.length
      ? await db
          .insert(leadSignals)
          .values(
            scored.added.map((signal) => ({
              id: `${lead.id}-deep-${signal.kind}`,
              userId,
              leadId: lead.id,
              kind: signal.kind,
              points: scored.points[signal.kind] ?? 0,
              sourceKind: "deep_search" as const,
              params: signal.params,
              summaryKey: `signals.summary.deep.${signal.key}`,
              summaryParams: {},
              url: new URL(plan.findings.find((finding) => finding.key === signal.key)?.path ?? "/", site).toString(),
              detectedAt: begin,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: leadSignals.id, kind: leadSignals.kind })
      : [];

    await db.insert(leadEvidence).values(
      plan.findings.map((finding) => {
        const kind = findingSignal(finding.key);
        return {
          id: `${analysisId}-${finding.key}`,
          userId,
          leadId: lead.id,
          signalId: kind ? (added.find((row) => row.kind === kind)?.id ?? lead.signals.find((signal) => signal.kind === kind)?.id ?? null) : null,
          url: new URL(finding.path, site).toString(),
          excerpt: finding.excerpt,
          highlight: finding.highlight,
          fetchedAt: begin,
          findingKey: finding.key,
          screenshot: finding.screenshot ? SCREENSHOT : null,
          deepAnalysisId: analysisId,
        };
      }),
    );

    await db
      .update(leads)
      .set({ needScore: scored.needAfter, score: scoreAfter })
      .where(and(eq(leads.id, lead.id), eq(leads.userId, userId)));
    await db.insert(leadEvents).values({
      id: `${analysisId}-done`,
      userId,
      leadId: lead.id,
      type: "deep_search_done",
      params: { scoreBefore: lead.score, scoreAfter },
      createdAt: new Date(begin.getTime() + seconds * 1000),
    });
  }

  const earlier = AT("2026-12-09T16:40:00Z");
  await db.insert(deepAnalyses).values({
    id: "seed-deep-nakhla-0",
    userId,
    leadId: third.id,
    searchId: SEARCH_ID,
    batchId: EARLIER_BATCH,
    position: 0,
    status: "expired",
    steps: [
      step(4, "navigate", "openSite", { host: third.domain ?? "" }),
      step(19, "pause", "bot_check"),
      step(300, "error", "expired"),
    ],
    scoreBefore: third.score,
    browserSeconds: 300,
    pagesVisited: 1,
    aiRequests: 2,
    startedAt: earlier,
    endedAt: new Date(earlier.getTime() + 300_000),
    createdAt: earlier,
  });

  // the app-wide counters: earlier this month plus today, so the sidebar reads «8 sur 20» for the month
  const today = moroccoDay(new Date());
  const monthStart = `${today.slice(0, 7)}-01`;
  const rows =
    today === monthStart
      ? [
          { day: today, key: QUOTA_KEYS.deepSearch, count: 8 },
          { day: today, key: QUOTA_KEYS.browserSeconds, count: 1140 },
        ]
      : [
          { day: monthStart, key: QUOTA_KEYS.deepSearch, count: 6 },
          { day: monthStart, key: QUOTA_KEYS.browserSeconds, count: 940 },
          { day: today, key: QUOTA_KEYS.deepSearch, count: 2 },
          { day: today, key: QUOTA_KEYS.browserSeconds, count: 200 },
        ];
  // the month rows hold the month's balance, as every claim writes it: «8 sur 20» reads from here
  const monthRows = [
    { day: monthStart, key: monthKey(QUOTA_KEYS.deepSearch), count: 8 },
    { day: monthStart, key: monthKey(QUOTA_KEYS.browserSeconds), count: 1140 },
  ];
  await db
    .insert(quotaUsage)
    .values([...rows, ...monthRows])
    .onConflictDoNothing();
};
