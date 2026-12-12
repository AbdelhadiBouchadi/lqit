import type { Route } from "next";

export const LEAD_STATUSES = ["new", "qualified", "contacted", "won", "lost", "discarded"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const SOCIAL_KINDS = ["facebook", "instagram", "tiktok", "link_in_bio", "whatsapp", "other"] as const;
export type SocialKind = (typeof SOCIAL_KINDS)[number];

export const FIT_CRITERIA = ["sector", "zone", "listing", "size", "notes"] as const;
export type FitCriterion = (typeof FIT_CRITERIA)[number];

export const FIT_VERDICTS = ["match", "partial", "no_match", "unknown"] as const;
export type FitVerdict = (typeof FIT_VERDICTS)[number];

// where a signal was seen; deep search writes the last one
export const SIGNAL_SOURCE_KINDS = ["places", "website", "pagespeed", "social", "deep_search"] as const;
export type SignalSourceKind = (typeof SIGNAL_SOURCE_KINDS)[number];

export const OSM_ELEMENT_TYPES = ["node", "way", "relation"] as const;
export type OsmElementType = (typeof OSM_ELEMENT_TYPES)[number];

export const EVIDENCE_EXCERPT_MAX = 300;

export const LEAD_STATUS_LABEL_KEYS = {
  new: "leads.status.new",
  qualified: "leads.status.qualified",
  contacted: "leads.status.contacted",
  won: "leads.status.won",
  lost: "leads.status.lost",
  discarded: "leads.status.discarded",
} as const satisfies Record<LeadStatus, string>;

// copying a draft moves an untouched lead forward; a lead already further along keeps its status
export const STATUSES_BEFORE_CONTACT: readonly LeadStatus[] = ["new", "qualified"];

export const LEAD_EVENT_TYPES = ["found", "status_changed", "draft_created"] as const;
export type LeadEventType = (typeof LEAD_EVENT_TYPES)[number];

export const MIN_SCORES = [0, 50, 75, 90] as const;
export type MinScore = (typeof MIN_SCORES)[number];

export const LEAD_SORTS = ["score", "fit", "need", "recent"] as const;
export type LeadSort = (typeof LEAD_SORTS)[number];

export const LEAD_SORT_LABEL_KEYS = {
  score: "leads.sort.score",
  fit: "leads.sort.fit",
  need: "leads.sort.need",
  recent: "leads.sort.recent",
} as const satisfies Record<LeadSort, string>;

export const LEAD_SOURCES = ["overture", "osm"] as const;

export const LEADS_PAGE_SIZE = 10;
export const BULK_MAX = 100;
export const EXPORT_MAX = 1000;
export const SEARCH_DEBOUNCE_MS = 300;
// a listing older than this gets «Fiche mise à jour en …» under the contacts
export const STALE_LISTING_MS = 365 * 24 * 60 * 60 * 1000;

export const LEADS_PATH: Route = "/leads";
// query is a serialized filter string, «?score=50&tri=need» or ""
export const leadPath = (id: string, query = "") => `/leads/${encodeURIComponent(id)}${query}` as Route;
export const leadsPath = (query = "") => `/leads${query}` as Route;
