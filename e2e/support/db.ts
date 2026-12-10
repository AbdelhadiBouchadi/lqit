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
