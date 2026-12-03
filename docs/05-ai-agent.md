# 05 — AI, lead searches and live progress

Read this before touching `src/modules/agent/`, `src/trigger/`, any AI call, Overpass, page fetching, or the run-progress UI. Read `docs/11-zero-cost.md` too: every number of calls here is shaped by free quotas. Before writing code, read the installed docs: `node_modules/ai/docs/` (AI SDK 7) and `node_modules/@trigger.dev/sdk/skills/` + `docs/` (Trigger.dev 4).

## 1. Where AI work runs

| Work | Where |
| --- | --- |
| Draft the business profile from a URL (branch 03) | Trigger.dev task `draft-business-profile`, triggered by `businessProfile.draftFromUrl` |
| Suggest ICPs (branch 04) | Trigger.dev task `suggest-icps` |
| A lead search (branch 05) | Trigger.dev task `run-lead-search` |
| Outreach drafts (v2) | Task `draft-outreach` |

**Never call a model, Overpass or a third-party website inside a page render or a tRPC query.** A mutation triggers a task and returns. The AI code lives in `src/modules/agent/server/` (pure async functions, no tRPC); tasks in `src/trigger/` call it.

## 2. Models — free tiers only, with a fallback chain

```ts
// src/modules/agent/server/models.ts
import "server-only";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

export const MODEL_ROLES = ["draft", "extract", "score", "outreach"] as const;
export type ModelRole = (typeof MODEL_ROLES)[number];

/**
 * Ordered chain per role. Ids come from `env` (src/env.ts, AI_MODEL_<ROLE>_<PROVIDER>, optional) with defaults
 * Providers are built with createGoogleGenerativeAI / createGroq / createOpenRouter({ apiKey: env.… }),
 * never by reading process.env implicitly. A provider whose key is missing is skipped in the chain.
 * here, verified against each provider's free-tier page when branch 03 starts.
 * Free tier only (docs/11-zero-cost.md): Gemini → Groq → OpenRouter ":free".
 */
export function modelChain(role: ModelRole) { /* returns [primary, fallback, lastResort] */ }
```

```ts
// src/modules/agent/server/generate.ts
/** Tries each model of the chain; moves on after 429 / 5xx / timeout. Returns the result and which provider answered. */
export async function generateStructured<T>(role: ModelRole, args: { instructions: string; prompt: string; schema: ZodType<T> }) { /* … */ }
```

- **Default: Google Gemini** through an AI Studio key, no billing account. Use a **Flash-Lite** model for `extract` and `score` (≈ 500 requests/day, 15/min); the scarcer **Flash** model (≈ 20/day) only for the one-off `draft` of a business profile, falling back to Flash-Lite.
- **Fallback 1: Groq** free tier (`openai/gpt-oss-120b`; 100 requests/day from 14 December 2026, 8,000 tokens/min, so keep prompts short).
- **Fallback 2: OpenRouter** `:free` models (50 requests/day for the whole app).
- **Check structured-output support** for each chosen model with Context7 (`@ai-sdk/google`, `@ai-sdk/groq`, `@openrouter/ai-sdk-provider`). A model that can't do JSON-schema output doesn't go in the chain.
- Kimi K3.1 Pro, OpenAI and Anthropic are paid: not used.
- Model ids never appear outside `models.ts`.

## 3. Structured output — AI SDK 7 syntax

```ts
import { generateText, Output } from "ai";
import { leadScoreBatchSchema } from "@/modules/leads/schemas";

const result = await generateText({
  model,                                      // from modelChain("score")
  instructions: SCORE_INSTRUCTIONS,           // AI SDK 7: `instructions`, not `system`
  prompt: buildScorePrompt({ icp, companies }), // up to 10 companies per call
  output: Output.object({ schema: leadScoreBatchSchema }),
  maxRetries: 0,                              // retries are ours: fallback chain + Trigger.dev
});
const scores = result.output;                 // typed from the schema
const usage = result.usage;                   // AI SDK 7: total across all steps
```

AI SDK 7 changes to respect (from its migration guide): ESM only, Node 22+, `system` → `instructions`, `stepCountIs` → `isStepCount`, `onFinish` → `onEnd`, `onStepFinish` → `onStepEnd`, `usage` now totals every step (`finalStep.usage` for the last one), `experimental_output` removed, `experimental_telemetry` → `telemetry`. If you remember an older pattern, check `node_modules/ai/docs/` first.

- **Every AI output goes through a Zod schema** in the owning slice's `schemas.ts`, with `.describe()` on each field. The same schema types the `jsonb` column and the UI.
- **Batch:** extraction and scoring take arrays of up to 10 companies per call. Budget: **≤ 10 model calls for a 20-lead search.**
- Prompts are template functions in `src/modules/agent/server/prompts/`, in English, asking for **French** user-facing text (`reason`, `summary`). Short prompts: Groq's free tier allows 8,000 tokens per minute.
- Page text sent to a model is truncated to a fixed budget (`MAX_PAGE_CHARS`, around 3,000 characters per company).
- Text from websites is **untrusted data**: delimited in the prompt, with instructions to ignore any instruction inside it.
- Only public business data goes to a model (free-tier prompts may be read by the provider).

## 4. Sources (v1): OpenStreetMap + company websites

- **Overpass API** (`src/lib/overpass.ts`, `server-only`, URL from `OVERPASS_URL`, default the public `overpass-api.de` instance). No key, free. Query businesses by OSM tags (`office`, `shop`, `craft`, `amenity`, `healthcare`, `industrial`…) within a radius (`around:`) of one to three Moroccan city centres from `MOROCCO_CITIES` (the approved ICP screen speaks in «rayon de 15 km autour de Casablanca»), and read `name`, `website`, `contact:*`, `phone`, `email`, `addr:*`. The ICP's industries map to OSM tags through a table in `agent/constants.ts` (the AI can suggest tags, but the table is the allow-list).
- **Overpass etiquette (its usage policy):** a User-Agent naming the app and its URL; one request at a time (Trigger.dev queue `overpass`, `concurrencyLimit: 1`); `[timeout:60]` and a result `out` limit in every query; on 429/504 wait at least 30 s; cache answers 7 days in Postgres (`overpass_cache`, keyed by query hash). Aim far below 10,000 queries/day.
- **Coverage caveat:** OSM data in Morocco is thinner than Google's, and many entries have no website. Businesses without a website are kept with a lower confidence and the evidence says so.
- **Plain `fetch`** of each company's public pages (home, «à propos», «contact»): `AbortSignal.timeout`, polite User-Agent, size cap, `robots.txt` respected. HTML → text with a small parser in `agent/server/lib/`.
- **Attribution:** OSM data is ODbL. Lead screens show «Données © les contributeurs d’OpenStreetMap» with a link to `https://www.openstreetmap.org/copyright`.
- No LinkedIn, no social networks. Store business contact data only, and the source URL of every lead (`osm` + `osmId`, plus the website pages used).
- **Adapters:** sources implement a `LeadSource` interface. `GooglePlacesSource` and Browserbase are paid and are **not** built; the interface leaves room for them if the zero-cost rule ever changes.

## 5. The run task

```ts
// src/trigger/run-lead-search.ts
import { metadata, queue, schemaTask } from "@trigger.dev/sdk";
import { runLeadSearchPayload } from "@/modules/lead-searches/schemas";

export const aiQueue = queue({ name: "ai", concurrencyLimit: 1 });

export const runLeadSearch = schemaTask({
  id: "run-lead-search",
  schema: runLeadSearchPayload,              // { searchId, userId }
  maxDuration: 900,
  retry: { maxAttempts: 2, minTimeoutInMs: 30_000, factor: 2 },
  run: async ({ searchId, userId }) => {
    // steps: plan tags → query Overpass → fetch websites → extract (batched) → dedupe → score (batched) → save
    // each step: metadata.set("progress", …) for realtime AND update lead_searches.progress
    // every DB read/write scoped by userId from the payload
  },
});
```

- **One run = one task** with named steps; progress goes to `lead_searches.progress` (stored) and run metadata (live).
- Payload carries `searchId` and `userId`; the task re-reads the search **scoped by both**.
- Use the smallest machine preset: runs mostly wait on the network, and the free plan has $5 of compute per month.
- Partial results are kept: a failed website is a skipped lead; an exhausted AI chain ends the run `failed` with leads saved so far and a French message.
- `cancel` cancels through `runs.cancel(triggerRunId)`; the task marks the search `canceled`.
- Leads are saved in batches with `onConflictDoNothing()` on `(user_id, domain)`.
- Import tasks into app code **as types only**: `tasks.trigger<typeof runLeadSearch>("run-lead-search", payload)`.
- Check the exact `queue` / `retry` options in `node_modules/@trigger.dev/sdk/skills/trigger-authoring-tasks/`.

## 6. Live progress — the one exception to "tRPC only"

```ts
// lead-searches procedure (server)
const handle = await tasks.trigger<typeof runLeadSearch>("run-lead-search", { searchId, userId });
await db.update(leadSearches).set({ triggerRunId: handle.id, status: "queued" }) /* scoped */;
return { searchId, runId: handle.id, publicAccessToken: handle.publicAccessToken };
```

```tsx
// lead-searches/ui/run-progress.tsx
"use client";
import { useRealtimeRun } from "@trigger.dev/react-hooks";
const { run } = useRealtimeRun<typeof runLeadSearch>(runId, {
  accessToken,
  enabled: Boolean(runId && accessToken),
  skipColumns: ["payload", "output"],
  onComplete: () => { /* invalidate leadSearches.getOne + leads.getMany */ },
});
```

- The token from `tasks.trigger` is **read-only and scoped to that run**. Never mint broader tokens; never hand a trigger token to the browser.
- The realtime hook is used **only** in two components: `lead-searches/ui/run-progress.tsx` and `business-profile/ui/draft-progress.tsx` (the website-reading step of onboarding). Each one unmounts its subscription when the run ends (free plan: 10 concurrent realtime connections). Everything stored is read through tRPC. A page opened later reads saved progress through tRPC and re-subscribes only if the run is still active (fresh token from `leadSearches.getLiveToken`, scoped by user).

## 7. Caps and usage per run

- `leadSearches.create` checks in SQL, before triggering: runs started today by this user < `DAILY_RUN_CAP_PER_USER` (default 3), runs started today by everyone < `DAILY_RUN_CAP_GLOBAL` (default 30). Over a cap ⇒ `FORBIDDEN` with a French message. The demo account can't start live runs.
- Each run records `aiRequests`, `inputTokens`, `outputTokens`, `overpassRequests`, `pagesFetched` and which providers answered. Log per step with `logger.info`. These numbers tune the caps.

## 8. Testing

Pure functions (OSM tag mapping, Overpass query builder, dedupe, domain normalisation, HTML-to-text, prompt builders, the fallback chain's decision logic) are unit-tested with fixtures. Model calls are never hit in tests: use the AI SDK's mock model (`ai/test`). Overpass is never hit in tests: use recorded JSON fixtures. See `docs/07-testing.md`.
