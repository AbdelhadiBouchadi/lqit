import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

import { neon } from "@neondatabase/serverless";

// a cap needs searches counted today, and a real run would spend free quota: the specs write the rows themselves
if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const sql = () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set for the e2e database helpers");
  return neon(url);
};

const STEPS = ["prepare", "query_places", "check_sites", "read_sites", "score", "save"] as const;

export interface SeededSearch {
  status: "completed" | "failed" | "canceled";
  countsTowardCap: boolean;
  leadsFound?: number;
  errorKey?: string | null;
}

const userIdOf = async (email: string) => {
  const rows = await sql()`select id from "user" where email = ${email}`;
  const id = rows[0]?.id;
  if (typeof id !== "string") throw new Error(`no user for ${email}`);
  return id;
};

export const insertIcp = async (email: string, name: string) => {
  const id = randomUUID();
  await sql()`insert into icps (id, user_id, name, sectors, cities, radius_km, target_size)
    values (${id}, ${await userIdOf(email)}, ${name}, ${JSON.stringify(["restaurant"])}::jsonb, ${JSON.stringify(["casablanca"])}::jsonb, 10, 'independent')`;
  return id;
};

// created now, so they land in today's count; the ids are returned for cleanup
export const insertSearches = async (email: string, icpId: string, name: string, searches: readonly SeededSearch[]) => {
  const userId = await userIdOf(email);
  const snapshot = {
    name,
    sectors: ["restaurant"],
    cities: ["casablanca"],
    radiusKm: 10,
    targetSize: "independent",
    wantedSignals: ["website_missing", "website_broken", "website_slow", "website_no_https", "social_only"],
    excludes: null,
  };
  const ids: string[] = [];
  for (const search of searches) {
    const id = randomUUID();
    const leads = search.leadsFound ?? 0;
    const progress = {
      steps: STEPS.map((key) => ({ key, status: search.status === "completed" ? "done" : key === "prepare" ? "done" : "skipped", params: {} })),
      events: [],
    };
    await sql()`insert into lead_searches
      (id, user_id, icp_id, icp_snapshot, sources, target_count, status, counts_toward_cap, progress, ai_request_budget, leads_found, leads_new, error_key, started_at, ended_at)
      values (${id}, ${userId}, ${icpId}, ${JSON.stringify(snapshot)}::jsonb, ${JSON.stringify(["overture"])}::jsonb, 20, ${search.status},
        ${search.countsTowardCap}, ${JSON.stringify(progress)}::jsonb, 10, ${leads}, ${leads}, ${search.errorKey ?? null}, now(), now())`;
    ids.push(id);
  }
  return ids;
};

// the app-wide cap counts every user's searches today, so specs never leave theirs behind
export const deleteSearches = async (ids: readonly string[]) => {
  if (ids.length) await sql()`delete from lead_searches where id = any(${ids as string[]})`;
};

export interface SeededLead {
  name: string;
  fit: number;
  need: number;
  status?: "new" | "qualified" | "contacted" | "won" | "lost" | "discarded";
  domain?: string | null;
  signals?: readonly { kind: "website_missing" | "website_broken" | "website_slow" | "website_no_https" | "social_only"; points: number }[];
  minutesAgo?: number;
}

// leads with their signals and a found event, as a finished search would leave them; the account's deletion cleans them up
export const insertLeads = async (email: string, icpId: string, searchId: string, leads: readonly SeededLead[]) => {
  const userId = await userIdOf(email);
  const ids: string[] = [];
  for (const lead of leads) {
    const id = randomUUID();
    const domain = lead.domain === undefined ? `${lead.name.toLowerCase().replace(/[^a-z]+/g, "-")}.test` : lead.domain;
    const fitCriteria = [
      { key: "sector", verdict: "match", params: { points: 12, match: "primary" } },
      { key: "zone", verdict: "match", params: { points: 8, km: 2.4 } },
      { key: "listing", verdict: "partial", params: { points: 6, phone: 1, email: 0, address: 1 } },
      { key: "size", verdict: "unknown", params: { points: 2 } },
      { key: "notes", verdict: "unknown", params: { points: 0 } },
    ];
    const createdAt = new Date(Date.now() - (lead.minutesAgo ?? 60) * 60_000).toISOString();
    await sql()`insert into leads
      (id, user_id, search_id, icp_id, source, overture_id, company_name, category, locality, city_key, lat, lon, phones, website, domain,
       fit_score, need_score, score, score_reason, fit_criteria, status, created_at, updated_at)
      values (${id}, ${userId}, ${searchId}, ${icpId}, 'overture', ${`e2e-${id}`}, ${lead.name}, 'restaurant', 'الدار البيضاء', 'casablanca', 33.589, -7.632,
        ${["+212 522 00 00 00"]}, ${domain ? `https://${domain}` : null}, ${domain}, ${lead.fit}, ${lead.need}, ${lead.fit + lead.need},
        'Restaurant de quartier sans site à jour.', ${JSON.stringify(fitCriteria)}::jsonb, ${lead.status ?? "new"}, ${createdAt}, ${createdAt})`;
    for (const signal of lead.signals ?? []) {
      await sql()`insert into lead_signals (id, user_id, lead_id, kind, points, source_kind, params, summary_key, summary_params)
        values (${`${id}-${signal.kind}`}, ${userId}, ${id}, ${signal.kind}, ${signal.points}, 'website',
          ${JSON.stringify(signal.kind === "website_slow" ? { band: "poor", ms: 6800 } : {})}::jsonb,
          ${signal.kind === "website_slow" ? "signals.summary.websiteSlowPsi" : "signals.summary.websiteMissing"},
          ${JSON.stringify(signal.kind === "website_slow" ? { seconds: "6,8" } : {})}::jsonb)`;
    }
    await sql()`insert into lead_events (id, user_id, lead_id, type, search_id, created_at, updated_at)
      values (${`${id}-found`}, ${userId}, ${id}, 'found', ${searchId}, ${createdAt}, ${createdAt})`;
    ids.push(id);
  }
  return ids;
};

export const insertEmailDraft = async (email: string, leadId: string, subject: string, body: string) => {
  const userId = await userIdOf(email);
  await sql()`insert into outreach_drafts (id, user_id, lead_id, channel, language, subject, body, status, provider)
    values (${randomUUID()}, ${userId}, ${leadId}, 'email', 'fr', ${subject}, ${body}, 'ready', 'google')`;
};

export interface SeededAnalysis {
  leadId: string;
  status: "done" | "waiting_user" | "expired";
  scoreBefore: number;
  scoreAfter?: number;
  pauseReason?: "bot_check" | null;
  // one deep-search evidence row with a screenshot, on the lead's site
  evidence?: { url: string; excerpt: string };
}

// a tiny jpeg: the thumbnail only has to load
const JPEG = Buffer.from(
  "/9j/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAFAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAQL/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCqAQX/2Q==",
  "base64",
);

// a batch as the run leaves it, without a browser: no session id and no run id, so the page never asks Browserbase or Trigger.dev
export const insertDeepBatch = async (email: string, searchId: string, analyses: readonly SeededAnalysis[]) => {
  const userId = await userIdOf(email);
  const batchId = randomUUID();
  for (const [position, analysis] of analyses.entries()) {
    const id = randomUUID();
    const ended = analysis.status !== "waiting_user";
    const steps = [
      { at: 3, kind: "navigate", messageKey: "openSite", params: { host: "site.test" } },
      ...(analysis.pauseReason ? [{ at: 12, kind: "pause", messageKey: analysis.pauseReason, params: {} }] : []),
      ...(analysis.evidence ? [{ at: 20, kind: "finding", messageKey: "booking_broken", params: { points: 35, counted: false } }] : []),
    ];
    await sql()`insert into deep_analyses
      (id, user_id, lead_id, search_id, batch_id, position, status, control, pause_reason, steps, score_before, score_after,
       browser_seconds, pages_visited, ai_requests, started_at, ended_at)
      values (${id}, ${userId}, ${analysis.leadId}, ${searchId}, ${batchId}, ${position}, ${analysis.status}, ${ended ? "agent" : "user"}, ${analysis.pauseReason ?? null},
        ${JSON.stringify(steps)}::jsonb, ${analysis.scoreBefore}, ${analysis.scoreAfter ?? null}, ${ended ? 95 : 0}, ${ended ? 3 : 1}, 4,
        now() - interval '2 minutes', ${ended ? new Date().toISOString() : null})`;
    if (analysis.evidence) {
      await sql()`insert into lead_evidence (id, user_id, lead_id, url, excerpt, highlight, fetched_at, finding_key, screenshot, deep_analysis_id)
        values (${randomUUID()}, ${userId}, ${analysis.leadId}, ${analysis.evidence.url}, ${analysis.evidence.excerpt}, null, now(),
          'booking_broken', ${JPEG}, ${id})`;
    }
  }
  return batchId;
};
