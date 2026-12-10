import "server-only";

import { createHash } from "node:crypto";

import { and, eq, gt } from "drizzle-orm";

import { db } from "@/database";
import { overpassCache } from "@/database/schema";
import { postOverpass, type OverpassResult } from "@/lib/overpass";
import { ICP_SECTORS } from "@/modules/icps/constants";

import { buildOverpassQuery, parseOverpassElements } from "../lib/overpass-query";
import type { CandidatePlace, LeadSource } from "./types";

export const OVERPASS_CACHE_DAYS = 7;

// the matched sector key stands in for a category, the same way Overture's keys do
export const osmCategory = (tags: Record<string, string>) =>
  ICP_SECTORS.find((sector) => sector.tags.some(({ key, value }) => tags[key] !== undefined && (value === null || tags[key] === value)))
    ?.key ?? null;

interface OsmSourceDeps {
  post?: (query: string) => Promise<OverpassResult>;
  database?: typeof db;
  // counts only the requests that reached Overpass, not cache hits
  onRequest?: () => void;
  now?: () => Date;
}

// one request per city, one after the other: the public instance allows two slots per client
export const createOsmSource = ({ post = postOverpass, database = db, onRequest, now = () => new Date() }: OsmSourceDeps = {}): LeadSource => ({
  key: "osm",
  async search(query, limit) {
    if (query.osmTags.length === 0) return [];
    const found: CandidatePlace[] = [];
    let failures = 0;
    for (const area of query.areas) {
      const text = buildOverpassQuery(query.osmTags, area, limit);
      const queryHash = createHash("sha256").update(text).digest("hex");
      const [cached] = await database
        .select({ response: overpassCache.response })
        .from(overpassCache)
        .where(and(eq(overpassCache.queryHash, queryHash), gt(overpassCache.expiresAt, now())))
        .limit(1);

      let json: unknown = cached?.response;
      if (json === undefined) {
        onRequest?.();
        const result = await post(text);
        if (!result.ok) {
          failures++;
          continue;
        }
        json = result.json;
        const expiresAt = new Date(now().getTime() + OVERPASS_CACHE_DAYS * 86_400_000);
        await database
          .insert(overpassCache)
          .values({ queryHash, response: json, expiresAt })
          .onConflictDoUpdate({ target: overpassCache.queryHash, set: { response: json, expiresAt, updatedAt: now() } });
      }
      found.push(...parseOverpassElements(json, osmCategory));
    }
    if (failures === query.areas.length && query.areas.length > 0) throw new Error("overpass unavailable");
    return found.slice(0, limit);
  },
});
