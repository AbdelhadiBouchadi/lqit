import type { Route } from "next";

export const LEAD_SEARCH_STATUSES = ["queued", "running", "completed", "failed", "canceled"] as const;
export type LeadSearchStatus = (typeof LEAD_SEARCH_STATUSES)[number];
export const ACTIVE_STATUSES: readonly LeadSearchStatus[] = ["queued", "running"];

export const LEAD_SEARCH_STATUS_LABEL_KEYS = {
  queued: "searches.status.queued",
  running: "searches.status.running",
  completed: "searches.status.completed",
  failed: "searches.status.failed",
  canceled: "searches.status.canceled",
} as const satisfies Record<LeadSearchStatus, string>;

// the run page's order; deep search adds its own step later
// "deep_search" is in a search's progress only when the user asked for it at launch
export const STEP_KEYS = ["prepare", "query_places", "check_sites", "read_sites", "score", "save", "deep_search"] as const;
export type StepKey = (typeof STEP_KEYS)[number];

export const STEP_STATUSES = ["pending", "running", "done", "failed", "skipped"] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export const SEARCH_EVENT_TYPES = ["provider_fallback", "source_topup"] as const;
export type SearchEventType = (typeof SEARCH_EVENT_TYPES)[number];

export const LEAD_SOURCE_KEYS = ["overture", "osm"] as const;
export type LeadSourceKey = (typeof LEAD_SOURCE_KEYS)[number];

export const TARGET_COUNTS = [10, 20, 30] as const;
export type TargetCount = (typeof TARGET_COUNTS)[number];
export const DEFAULT_TARGET_COUNT: TargetCount = 20;

// stored on the row, translated on screen; the keys exist under errors.searches in fr.json
export const SEARCH_ERROR_KEYS = {
  placesUnavailable: "errors.searches.placesUnavailable",
  aiQuota: "errors.searches.aiQuota",
  noPlaces: "errors.searches.noPlaces",
  failed: "errors.searches.failed",
  startFailed: "errors.searches.startFailed",
} as const;
export type SearchErrorKey = (typeof SEARCH_ERROR_KEYS)[keyof typeof SEARCH_ERROR_KEYS];

export const LEAD_SEARCH_TASK_ID = "run-lead-search";
// queued for the whole ttl, then executing for maxDuration: nothing can still be alive after that
export const RUN_TTL_S = 15 * 60;
export const RUN_MAX_DURATION_S = 900;
export const RUN_DEADLINE_MS = (RUN_TTL_S + RUN_MAX_DURATION_S) * 1000;
// past this an active row is checked with Trigger.dev instead of trusted
export const RUN_STALE_MS = 10 * 60_000;

export const SEARCHES_PAGE_SIZE = 10;
export const LIST_ACTIVE_POLL_MS = 5000;

export const SEARCHES_PATH: Route = "/recherches";
export const NEW_SEARCH_PATH: Route = "/recherches/nouvelle";
export const searchPath = (id: string) => `/recherches/${id}` as Route;
export const newSearchPath = (icpId: string) => `/recherches/nouvelle?icp=${encodeURIComponent(icpId)}` as Route;
// «Voir les N nouveaux leads»: the table filtered to this search's leads still marked new
export const searchLeadsPath = (id: string) => `/leads?recherche=${encodeURIComponent(id)}&statut=new` as Route;

// product names, shown as is in «Modèle» and the fallback alert
export const PROVIDER_NAMES: Record<string, string> = { google: "Gemini", groq: "Groq", openrouter: "OpenRouter" };
export const providerName = (key: string | null) => (key ? (PROVIDER_NAMES[key] ?? key) : "");
