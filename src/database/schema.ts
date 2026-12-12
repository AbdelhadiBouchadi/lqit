import { relations, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  primaryKey,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";

// type-only: drizzle-kit loads this file without the `@/` alias
import type { CityKey } from "../lib/morocco-cities";
import type { ProfileField } from "../modules/business-profile/constants";
import type { SourcePage } from "../modules/business-profile/schemas";
import type { NeedSignalKey, SectorKey } from "../modules/icps/constants";
import type { LeadSourceKey } from "../modules/lead-searches/constants";
import type { IcpSnapshot, SearchProgress } from "../modules/lead-searches/schemas";
import type { FitCriterionResult, SignalParams, SiteContact, SocialLink } from "../modules/leads/schemas";
import type { DeepStep } from "../modules/deep-search/schemas";
import type { CallStep } from "../modules/outreach/schemas";

const instant = (name: string) => timestamp(name, { withTimezone: true });

// neon-http sends parameters as json text, so bytes travel as postgres hex ("\\x…") both ways
const bytea = customType<{ data: Buffer; driverData: string | Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) => `\\x${value.toString("hex")}`,
  fromDriver: (value) => (typeof value === "string" ? Buffer.from(value.replace(/^\\x/, ""), "hex") : Buffer.from(value)),
});

const timestamps = {
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// Better Auth tables, from its CLI (`pnpm dlx auth@1.7.29 generate`) with timestamptz and `defaultNow()` on every
// `updatedAt`. Better Auth reads and writes these column names, so don't rename them; it also generates the ids.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  ...timestamps,
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: instant("expires_at").notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: instant("access_token_expires_at"),
    refreshTokenExpiresAt: instant("refresh_token_expires_at"),
    scope: text("scope"),
    /** The credential account's password hash (scrypt). Never selected outside Better Auth. */
    password: text("password"),
    ...timestamps,
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: instant("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const icpSuggestStatus = pgEnum("icp_suggest_status", ["idle", "running", "failed"]);

export const profileDraftStatus = pgEnum("profile_draft_status", ["idle", "drafting", "ready", "failed"]);

export const businessProfiles = pgTable("business_profiles", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => nanoid()),
  // one profile per user: the unique constraint is also the upsert target
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  websiteUrl: text("website_url"),
  companyName: text("company_name"),
  offer: text("offer"),
  currentCustomers: text("current_customers"),
  strengths: jsonb("strengths").$type<string[]>().notNull().default([]),
  serviceArea: jsonb("service_area").$type<CityKey[]>().notNull().default([]),
  aiFields: jsonb("ai_fields").$type<ProfileField[]>().notNull().default([]),
  sourcePages: jsonb("source_pages").$type<SourcePage[]>().notNull().default([]),
  // the day is Morocco's, computed by the app, so the cap resets at local midnight
  draftDay: date("draft_day", { mode: "string" }),
  draftCount: integer("draft_count").notNull().default(0),
  draftStatus: profileDraftStatus("draft_status").notNull().default("idle"),
  draftRunId: text("draft_run_id"),
  draftError: text("draft_error"),
  draftedAt: instant("drafted_at"),
  confirmedAt: instant("confirmed_at"),
  icpSuggestStatus: icpSuggestStatus("icp_suggest_status").notNull().default("idle"),
  icpSuggestRunId: text("icp_suggest_run_id"),
  icpSuggestDay: date("icp_suggest_day", { mode: "string" }),
  icpSuggestCount: integer("icp_suggest_count").notNull().default(0),
  outreachDraftDay: date("outreach_draft_day", { mode: "string" }),
  outreachDraftCount: integer("outreach_draft_count").notNull().default(0),
  ...timestamps,
});

export const icpTargetSize = pgEnum("icp_target_size", ["any", "independent", "small_chain", "large"]);
export const icpStatus = pgEnum("icp_status", ["suggested", "active"]);
export const icpOrigin = pgEnum("icp_origin", ["manual", "ai"]);

export const icps = pgTable(
  "icps",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sectors: jsonb("sectors").$type<SectorKey[]>().notNull(),
    cities: jsonb("cities").$type<CityKey[]>().notNull(),
    radiusKm: integer("radius_km").notNull(),
    targetSize: icpTargetSize("target_size").notNull().default("any"),
    // every row gets all five: the old OSM tags acted as filters, these only add points
    wantedSignals: jsonb("wanted_signals")
      .$type<NeedSignalKey[]>()
      .notNull()
      .default(["website_missing", "website_broken", "website_slow", "website_no_https", "social_only"]),
    aiSignals: boolean("ai_signals").notNull().default(false),
    // shown as «Notes pour l'IA»; the column keeps its name so the migration needs no rename prompt
    excludes: text("excludes"),
    status: icpStatus("status").notNull().default("active"),
    origin: icpOrigin("origin").notNull().default("manual"),
    rationale: text("rationale"),
    ...timestamps,
  },
  (table) => [index("icps_user_id_status_updated_at_idx").on(table.userId, table.status, table.updatedAt)],
);

// Overture Maps places for Morocco: shared public data with no owner, written only by `pnpm places:import`
const placeColumns = () => ({
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  basicCategory: text("basic_category"),
  taxonomyPrimary: text("taxonomy_primary"),
  taxonomyAlternates: text("taxonomy_alternates").array().notNull().default(sql`'{}'::text[]`),
  confidence: real("confidence").notNull(),
  operatingStatus: text("operating_status"),
  websites: text("websites").array().notNull().default(sql`'{}'::text[]`),
  socials: text("socials").array().notNull().default(sql`'{}'::text[]`),
  emails: text("emails").array().notNull().default(sql`'{}'::text[]`),
  phones: text("phones").array().notNull().default(sql`'{}'::text[]`),
  address: text("address"),
  locality: text("locality"),
  postcode: text("postcode"),
  region: text("region"),
  lat: doublePrecision("lat").notNull(),
  lon: doublePrecision("lon").notNull(),
  sourceDatasets: text("source_datasets").array().notNull().default(sql`'{}'::text[]`),
  sourceUpdatedAt: instant("source_updated_at"),
  release: text("release").notNull(),
  importedAt: instant("imported_at").notNull().defaultNow(),
});

export const places = pgTable("places", placeColumns(), (table) => [
  index("places_lat_lon_idx").on(table.lat, table.lon),
  index("places_basic_category_idx").on(table.basicCategory),
  index("places_taxonomy_primary_idx").on(table.taxonomyPrimary),
  index("places_taxonomy_alternates_idx").using("gin", table.taxonomyAlternates),
]);

// the import's landing table: no indexes, so the bulk write stays fast; emptied after each import
export const placesStaging = pgTable("places_staging", placeColumns());

export const leadSearchStatus = pgEnum("lead_search_status", ["queued", "running", "completed", "failed", "canceled"]);

const counter = (name: string) => integer(name).notNull().default(0);

export const leadSearches = pgTable(
  "lead_searches",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // a deleted profile keeps its searches: the snapshot holds what they ran with
    icpId: text("icp_id").references(() => icps.id, { onDelete: "set null" }),
    icpSnapshot: jsonb("icp_snapshot").$type<IcpSnapshot>().notNull(),
    sources: jsonb("sources").$type<LeadSourceKey[]>().notNull().default([]),
    placesRelease: text("places_release"),
    targetCount: integer("target_count").notNull(),
    deepSearchBest: boolean("deep_search_best").notNull().default(false),
    status: leadSearchStatus("status").notNull().default("queued"),
    // failed searches and searches with no lead give their attempt back
    countsTowardCap: boolean("counts_toward_cap").notNull().default(true),
    triggerRunId: text("trigger_run_id"),
    progress: jsonb("progress").$type<SearchProgress>().notNull().default({ steps: [], events: [] }),
    aiRequests: counter("ai_requests"),
    aiRequestBudget: counter("ai_request_budget"),
    inputTokens: counter("input_tokens"),
    outputTokens: counter("output_tokens"),
    overpassRequests: counter("overpass_requests"),
    pagesFetched: counter("pages_fetched"),
    sitesChecked: counter("sites_checked"),
    placesFound: counter("places_found"),
    placesWithWebsite: counter("places_with_website"),
    placesWithSocial: counter("places_with_social"),
    leadsFound: counter("leads_found"),
    leadsNew: counter("leads_new"),
    leadsKnown: counter("leads_known"),
    signalCounts: jsonb("signal_counts").$type<Partial<Record<NeedSignalKey, number>>>().notNull().default({}),
    providersUsed: jsonb("providers_used").$type<string[]>().notNull().default([]),
    startedAt: instant("started_at"),
    endedAt: instant("ended_at"),
    errorKey: text("error_key"),
    ...timestamps,
  },
  (table) => [
    index("lead_searches_user_id_created_at_idx").on(table.userId, table.createdAt),
    // the daily caps count by creation time across all users
    index("lead_searches_created_at_idx").on(table.createdAt),
    index("lead_searches_icp_id_idx").on(table.icpId),
  ],
);

// OSM answers for 7 days; backup source only, so a stale hit costs nothing but freshness
export const overpassCache = pgTable(
  "overpass_cache",
  {
    queryHash: text("query_hash").primaryKey(),
    response: jsonb("response").notNull(),
    expiresAt: instant("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [index("overpass_cache_expires_at_idx").on(table.expiresAt)],
);

export const leadSource = pgEnum("lead_source", ["overture", "osm"]);
export const leadStatus = pgEnum("lead_status", ["new", "qualified", "contacted", "won", "lost", "discarded"]);
export const needSignal = pgEnum("need_signal", [
  "website_missing",
  "website_broken",
  "website_slow",
  "website_no_https",
  "social_only",
]);
export const signalSourceKind = pgEnum("signal_source_kind", ["places", "website", "pagespeed", "social", "deep_search"]);

// business data only, never a person's name or role; everything is copied at save time so a later import can't break it
export const leads = pgTable(
  "leads",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    searchId: text("search_id")
      .notNull()
      .references(() => leadSearches.id, { onDelete: "cascade" }),
    icpId: text("icp_id").references(() => icps.id, { onDelete: "set null" }),
    source: leadSource("source").notNull(),
    overtureId: text("overture_id"),
    osmType: text("osm_type"),
    osmId: bigint("osm_id", { mode: "number" }),
    companyName: text("company_name").notNull(),
    category: text("category"),
    address: text("address"),
    locality: text("locality"),
    lat: doublePrecision("lat"),
    lon: doublePrecision("lon"),
    phones: text("phones").array().notNull().default(sql`'{}'::text[]`),
    emails: text("emails").array().notNull().default(sql`'{}'::text[]`),
    website: text("website"),
    domain: text("domain"),
    socialLinks: jsonb("social_links").$type<SocialLink[]>().notNull().default([]),
    sourceConfidence: real("source_confidence"),
    sourceUpdatedAt: instant("source_updated_at"),
    siteContacts: jsonb("site_contacts").$type<SiteContact[]>().notNull().default([]),
    neighbourhood: text("neighbourhood"),
    cityKey: text("city_key"),
    fitScore: integer("fit_score").notNull(),
    needScore: integer("need_score").notNull(),
    score: integer("score").notNull(),
    scoreReason: text("score_reason"),
    fitCriteria: jsonb("fit_criteria").$type<FitCriterionResult[]>().notNull().default([]),
    status: leadStatus("status").notNull().default("new"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("leads_user_id_overture_id_key").on(table.userId, table.overtureId).where(sql`${table.overtureId} is not null`),
    uniqueIndex("leads_user_id_osm_key")
      .on(table.userId, table.osmType, table.osmId)
      .where(sql`${table.osmId} is not null`),
    uniqueIndex("leads_user_id_domain_key").on(table.userId, table.domain).where(sql`${table.domain} is not null`),
    index("leads_user_id_score_idx").on(table.userId, table.score),
    index("leads_user_id_need_score_idx").on(table.userId, table.needScore),
    index("leads_user_id_fit_score_idx").on(table.userId, table.fitScore),
    index("leads_user_id_status_idx").on(table.userId, table.status),
    index("leads_user_id_created_at_idx").on(table.userId, table.createdAt),
    index("leads_search_id_idx").on(table.searchId),
    check("leads_fit_score_range", sql`${table.fitScore} between 0 and 40`),
    check("leads_need_score_range", sql`${table.needScore} between 0 and 60`),
    check("leads_score_sum", sql`${table.score} = ${table.fitScore} + ${table.needScore}`),
  ],
);

export const leadSignals = pgTable(
  "lead_signals",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    kind: needSignal("kind").notNull(),
    // 0 when the profile doesn't want this signal: it is still shown
    points: integer("points").notNull(),
    sourceKind: signalSourceKind("source_kind").notNull(),
    params: jsonb("params").$type<SignalParams>().notNull().default({}),
    summaryKey: text("summary_key").notNull(),
    summaryParams: jsonb("summary_params").$type<SignalParams>().notNull().default({}),
    url: text("url"),
    detectedAt: instant("detected_at").notNull().defaultNow(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("lead_signals_lead_id_kind_source_key").on(table.leadId, table.kind, table.sourceKind),
    index("lead_signals_user_id_kind_idx").on(table.userId, table.kind),
  ],
);

export const leadEvidence = pgTable(
  "lead_evidence",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    signalId: text("signal_id").references(() => leadSignals.id, { onDelete: "set null" }),
    url: text("url").notNull(),
    // from the business's own pages only, cross-checked against the fetched text
    excerpt: text("excerpt").notNull(),
    highlight: text("highlight"),
    fetchedAt: instant("fetched_at").notNull(),
    // which deep-search finding this evidence shows; null for evidence read by a search
    findingKey: text("finding_key"),
    // a small jpeg of the page the deep search read, at most 200 KB; never selected in lists
    screenshot: bytea("screenshot"),
    deepAnalysisId: text("deep_analysis_id").references((): AnyPgColumn => deepAnalyses.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (table) => [
    index("lead_evidence_lead_id_idx").on(table.leadId),
    index("lead_evidence_user_id_idx").on(table.userId),
    index("lead_evidence_deep_analysis_id_idx").on(table.deepAnalysisId),
  ],
);

export const leadEventType = pgEnum("lead_event_type", ["found", "status_changed", "draft_created", "deep_search_done"]);

// the lead's history; neon-http has no transactions, so an event is written after the change it records
export const leadEvents = pgTable(
  "lead_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    type: leadEventType("type").notNull(),
    fromStatus: leadStatus("from_status"),
    toStatus: leadStatus("to_status"),
    searchId: text("search_id").references(() => leadSearches.id, { onDelete: "set null" }),
    params: jsonb("params").$type<Record<string, string | number | null>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [index("lead_events_lead_id_created_at_idx").on(table.leadId, table.createdAt)],
);

export const draftChannel = pgEnum("draft_channel", ["email", "whatsapp", "call"]);
export const draftLanguage = pgEnum("draft_language", ["fr", "darija_latin"]);
export const draftStatus = pgEnum("draft_status", ["drafting", "ready", "failed"]);

// one draft per lead, channel and language: «Régénérer» rewrites it in place
export const outreachDrafts = pgTable(
  "outreach_drafts",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    channel: draftChannel("channel").notNull(),
    language: draftLanguage("language").notNull(),
    subject: text("subject"),
    body: text("body"),
    steps: jsonb("steps").$type<CallStep[]>(),
    signalIds: jsonb("signal_ids").$type<string[]>().notNull().default([]),
    status: draftStatus("status").notNull().default("drafting"),
    triggerRunId: text("trigger_run_id"),
    provider: text("provider"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("outreach_drafts_lead_id_channel_language_key").on(table.leadId, table.channel, table.language),
    index("outreach_drafts_user_id_lead_id_idx").on(table.userId, table.leadId),
  ],
);

export const deepStatus = pgEnum("deep_status", ["queued", "running", "waiting_user", "done", "expired", "failed", "canceled"]);
export const deepControl = pgEnum("deep_control", ["agent", "user"]);
export const deepPauseReason = pgEnum("deep_pause_reason", ["bot_check", "cookie_wall", "sign_in", "page_error", "user"]);

// one row per lead analysed in a live browser; the rows of one batch share a batch id and a run.
// The live view url gives control of the browser, so it is never stored here
export const deepAnalyses = pgTable(
  "deep_analyses",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    leadId: text("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    searchId: text("search_id")
      .notNull()
      .references(() => leadSearches.id, { onDelete: "cascade" }),
    batchId: text("batch_id").notNull(),
    position: integer("position").notNull(),
    status: deepStatus("status").notNull().default("queued"),
    control: deepControl("control").notNull().default("agent"),
    pauseReason: deepPauseReason("pause_reason"),
    skipRequested: boolean("skip_requested").notNull().default(false),
    browserbaseSessionId: text("browserbase_session_id"),
    triggerRunId: text("trigger_run_id"),
    steps: jsonb("steps").$type<DeepStep[]>().notNull().default([]),
    scoreBefore: integer("score_before"),
    scoreAfter: integer("score_after"),
    browserSeconds: counter("browser_seconds"),
    pagesVisited: counter("pages_visited"),
    aiRequests: counter("ai_requests"),
    // a technical failure gives the analysis back
    countsTowardCap: boolean("counts_toward_cap").notNull().default(true),
    startedAt: instant("started_at"),
    endedAt: instant("ended_at"),
    errorKey: text("error_key"),
    ...timestamps,
  },
  (table) => [
    index("deep_analyses_user_id_created_at_idx").on(table.userId, table.createdAt),
    index("deep_analyses_batch_id_position_idx").on(table.batchId, table.position),
    index("deep_analyses_lead_id_idx").on(table.leadId),
  ],
);

// app-wide counters of shared free amounts (deep searches, browser seconds): no user data, so no user_id.
// One row per Morocco day and key; a unit is claimed by an upsert that refuses past the cap
export const quotaUsage = pgTable(
  "quota_usage",
  {
    day: date("day", { mode: "string" }).notNull(),
    key: text("key").notNull(),
    count: integer("count").notNull().default(0),
    ...timestamps,
  },
  (table) => [primaryKey({ columns: [table.day, table.key] })],
);

// Better Auth's limiter counters, one row per IP and path; lastRequest is epoch ms because Better Auth compares numbers
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const userRelations = relations(user, ({ many, one }) => ({
  sessions: many(session),
  accounts: many(account),
  businessProfile: one(businessProfiles),
  icps: many(icps),
  leadSearches: many(leadSearches),
  leads: many(leads),
}));

export const icpRelations = relations(icps, ({ one, many }) => ({
  user: one(user, { fields: [icps.userId], references: [user.id] }),
  searches: many(leadSearches),
}));

export const leadSearchRelations = relations(leadSearches, ({ one, many }) => ({
  user: one(user, { fields: [leadSearches.userId], references: [user.id] }),
  icp: one(icps, { fields: [leadSearches.icpId], references: [icps.id] }),
  leads: many(leads),
}));

export const leadRelations = relations(leads, ({ one, many }) => ({
  user: one(user, { fields: [leads.userId], references: [user.id] }),
  search: one(leadSearches, { fields: [leads.searchId], references: [leadSearches.id] }),
  icp: one(icps, { fields: [leads.icpId], references: [icps.id] }),
  signals: many(leadSignals),
  evidence: many(leadEvidence),
  events: many(leadEvents),
  drafts: many(outreachDrafts),
  deepAnalyses: many(deepAnalyses),
}));

export const deepAnalysisRelations = relations(deepAnalyses, ({ one }) => ({
  lead: one(leads, { fields: [deepAnalyses.leadId], references: [leads.id] }),
  search: one(leadSearches, { fields: [deepAnalyses.searchId], references: [leadSearches.id] }),
}));

export const leadEventRelations = relations(leadEvents, ({ one }) => ({
  lead: one(leads, { fields: [leadEvents.leadId], references: [leads.id] }),
}));

export const outreachDraftRelations = relations(outreachDrafts, ({ one }) => ({
  lead: one(leads, { fields: [outreachDrafts.leadId], references: [leads.id] }),
}));

export const leadSignalRelations = relations(leadSignals, ({ one }) => ({
  lead: one(leads, { fields: [leadSignals.leadId], references: [leads.id] }),
}));

export const leadEvidenceRelations = relations(leadEvidence, ({ one }) => ({
  lead: one(leads, { fields: [leadEvidence.leadId], references: [leads.id] }),
  signal: one(leadSignals, { fields: [leadEvidence.signalId], references: [leadSignals.id] }),
}));

export const businessProfileRelations = relations(businessProfiles, ({ one }) => ({
  user: one(user, { fields: [businessProfiles.userId], references: [user.id] }),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));
