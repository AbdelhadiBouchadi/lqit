import { relations } from "drizzle-orm";
import { bigint, boolean, date, index, integer, jsonb, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";

// type-only: drizzle-kit loads this file without the `@/` alias
import type { CityKey } from "../lib/morocco-cities";
import type { ProfileField } from "../modules/business-profile/constants";
import type { SourcePage } from "../modules/business-profile/schemas";
import type { SectorKey, SignalKey } from "../modules/icps/constants";

const instant = (name: string) => timestamp(name, { withTimezone: true });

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
    signals: jsonb("signals").$type<SignalKey[]>().notNull().default([]),
    excludes: text("excludes"),
    status: icpStatus("status").notNull().default("active"),
    origin: icpOrigin("origin").notNull().default("manual"),
    rationale: text("rationale"),
    ...timestamps,
  },
  (table) => [index("icps_user_id_status_updated_at_idx").on(table.userId, table.status, table.updatedAt)],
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
}));

export const icpRelations = relations(icps, ({ one }) => ({
  user: one(user, { fields: [icps.userId], references: [user.id] }),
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
