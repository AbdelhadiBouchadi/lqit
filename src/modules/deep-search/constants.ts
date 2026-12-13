import type { Route } from "next";

import type { NeedSignalKey } from "@/modules/icps/constants";

export const DEEP_STATUSES = ["queued", "running", "waiting_user", "done", "expired", "failed", "canceled"] as const;
export type DeepStatus = (typeof DEEP_STATUSES)[number];
export const ACTIVE_DEEP_STATUSES: readonly DeepStatus[] = ["queued", "running", "waiting_user"];
// a browser is open: the live view and the take-over controls only make sense here
export const LIVE_DEEP_STATUSES: readonly DeepStatus[] = ["running", "waiting_user"];
export const ENDED_DEEP_STATUSES: readonly DeepStatus[] = ["done", "expired", "failed", "canceled"];

export const DEEP_CONTROLS = ["agent", "user"] as const;
export type DeepControl = (typeof DEEP_CONTROLS)[number];

export const DEEP_PAUSE_REASONS = ["bot_check", "cookie_wall", "sign_in", "page_error", "user"] as const;
export type DeepPauseReason = (typeof DEEP_PAUSE_REASONS)[number];

export const DEEP_STEP_KINDS = ["navigate", "check", "finding", "pause", "takeover", "handback", "skip", "error"] as const;
export type DeepStepKind = (typeof DEEP_STEP_KINDS)[number];

// what the agent can report; each maps to one of the five need signals, or adds evidence only
export const DEEP_FINDINGS = [
  { key: "booking_broken", signal: "website_broken" },
  { key: "link_broken", signal: "website_broken" },
  { key: "form_error", signal: "website_broken" },
  { key: "no_https", signal: "website_no_https" },
  { key: "whatsapp_only", signal: "social_only" },
  { key: "social_no_website", signal: "social_only" },
  { key: "phone_only", signal: null },
  { key: "no_booking", signal: null },
  { key: "social_active", signal: null },
  { key: "social_inactive", signal: null },
] as const satisfies readonly { key: string; signal: NeedSignalKey | null }[];
export type DeepFindingKey = (typeof DEEP_FINDINGS)[number]["key"];
export const DEEP_FINDING_KEYS = DEEP_FINDINGS.map((finding) => finding.key) as [DeepFindingKey, ...DeepFindingKey[]];
export const findingSignal = (key: DeepFindingKey): NeedSignalKey | null =>
  DEEP_FINDINGS.find((finding) => finding.key === key)?.signal ?? null;
// the only findings a run may still emit: an HTTP error seen by the browser and confirmed by a second fetch;
// the other keys stay above so old journals and evidence still render
export const VERIFIED_FINDING_KEYS = ["link_broken", "booking_broken"] as const satisfies readonly DeepFindingKey[];
export type VerifiedFindingKey = (typeof VERIFIED_FINDING_KEYS)[number];
export const isVerifiedFinding = (key: string): key is VerifiedFindingKey => (VERIFIED_FINDING_KEYS as readonly string[]).includes(key);
// the confirmation fetch waits this long after the browser load, so one hiccup isn't read twice
export const DEEP_CONFIRM_DELAY_MS = 3000;

export const QUOTA_KEYS = { deepSearch: "deep_search", browserSeconds: "browser_seconds" } as const;
export type QuotaKey = (typeof QUOTA_KEYS)[keyof typeof QUOTA_KEYS];
// the month's balance lives in its own row, on the month's first day, so every claim of the key locks the same row
export const monthKey = (key: QuotaKey) => `${key}:month`;

export const DEEP_TASK_ID = "run-deep-search";
// queued for the ttl, then two sessions of five minutes and the bookkeeping around them
export const DEEP_RUN_TTL_S = 15 * 60;
export const DEEP_MAX_DURATION_S = 900;
export const DEEP_RUN_DEADLINE_MS = (DEEP_RUN_TTL_S + DEEP_MAX_DURATION_S) * 1000;

export const DEEP_BATCH_MAX = 2;
// upload, attach, teardown and the result writes happen outside the browser session, around each one
export const DEEP_SESSION_OVERHEAD_S = 60;
// every session of a batch, with its overhead, fits in one task run: 390 s
export const DEEP_SESSION_SECONDS_MAX = Math.floor(DEEP_MAX_DURATION_S / DEEP_BATCH_MAX) - DEEP_SESSION_OVERHEAD_S;
// a model call must end this long before the session does, for the release and the result writes
export const DEEP_END_RESERVE_MS = 15_000;
export const DEEP_STEPS_MAX = 60;
// run metadata carries the tail of the journal only; the row holds all of it
export const DEEP_LIVE_JOURNAL_MAX = 40;
export const DEEP_AI_CALLS_MAX = 15;
export const DEEP_SITE_LINKS_MAX = 4;
export const DEEP_POLL_MS = 2000;
export const DEEP_VIEWPORT = { width: 1280, height: 800 } as const;
export const SCREENSHOT_MAX_BYTES = 200 * 1024;
export const SCREENSHOT_QUALITY = 50;
// the queued page asks again until the run has a browser to show
export const DEEP_ACTIVE_POLL_MS = 4000;

export const DEEP_ERROR_KEYS = {
  monthBudget: "errors.deep.monthBudget",
  failed: "errors.deep.failed",
  browserUnavailable: "errors.deep.browserUnavailable",
  startFailed: "errors.deep.startFailed",
  notSaved: "errors.deep.notSaved",
  userCap: "errors.deep.userCap",
  globalCap: "errors.deep.globalCap",
  monthCap: "errors.deep.monthCap",
  notActive: "errors.deep.notActive",
  notFound: "errors.deep.notFound",
  noLeads: "errors.deep.noLeads",
  sameSearch: "errors.deep.sameSearch",
} as const;
export type DeepErrorKey = (typeof DEEP_ERROR_KEYS)[keyof typeof DEEP_ERROR_KEYS];

export const DEEP_STATUS_LABEL_KEYS = {
  queued: "deepSearch.status.queued",
  running: "deepSearch.status.running",
  waiting_user: "deepSearch.status.waiting_user",
  done: "deepSearch.status.done",
  expired: "deepSearch.status.expired",
  failed: "deepSearch.status.failed",
  canceled: "deepSearch.status.canceled",
} as const satisfies Record<DeepStatus, string>;

export const analysisPath = (searchId: string, batchId?: string) =>
  `/recherches/${encodeURIComponent(searchId)}/analyse${batchId ? `?lot=${encodeURIComponent(batchId)}` : ""}` as Route;
// «Voir les leads analysés»: the search's leads, best first
export const analysedLeadsPath = (searchId: string) => `/leads?recherche=${encodeURIComponent(searchId)}&tri=score` as Route;

// the demo's recorded analysis: one batch, replayed from a video stored with the app, never a live browser
export const DEMO_REPLAY_BATCH_ID = "demo-deep-batch-replay";
export const DEMO_REPLAY_VIDEO = "/demo/replay.mp4";
export const DEMO_REPLAY_POSTER = "/demo/replay-poster.jpg";
export const REPLAY_CHAPTERS = ["site", "contact", "social", "summary"] as const;
export type ReplayChapter = (typeof REPLAY_CHAPTERS)[number];
export const REPLAY_RATES = [1, 2] as const;
export type ReplayRate = (typeof REPLAY_RATES)[number];
// the recording's limits: a free deep search lasts five minutes at most
export const REPLAY_MAX_SECONDS = 390;
