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
