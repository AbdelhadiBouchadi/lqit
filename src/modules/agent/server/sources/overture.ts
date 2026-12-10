import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/database";
import { placesWhere, primaryCategoryMatch } from "@/lib/places";

import type { CandidatePlace, LeadSource } from "./types";

interface PlaceRow extends Record<string, unknown> {
  id: string;
  name: string;
  basic_category: string | null;
  taxonomy_primary: string | null;
  address: string | null;
  locality: string | null;
  lat: number;
  lon: number;
  websites: string[];
  socials: string[];
  phones: string[];
  emails: string[];
  confidence: number;
  source_updated_at: string | null;
  primary_match: boolean;
}

export const toCandidate = (row: PlaceRow): CandidatePlace => ({
  source: "overture",
  overtureId: row.id,
  osmType: null,
  osmId: null,
  name: row.name,
  category: row.basic_category ?? row.taxonomy_primary,
  categoryMatch: row.primary_match ? "primary" : "alternate",
  address: row.address,
  locality: row.locality,
  lat: Number(row.lat),
  lon: Number(row.lon),
  websites: row.websites,
  socials: row.socials,
  phones: row.phones,
  emails: row.emails,
  confidence: Number(row.confidence),
  updatedAt: row.source_updated_at ? new Date(row.source_updated_at) : null,
});

// public data, so the one read in a run not scoped to the user; the user only narrows out their known leads
export const createOverturePlacesSource = (userId: string, database = db): LeadSource => ({
  key: "overture",
  async search(query, limit) {
    if (query.areas.length === 0 || query.categories.length === 0) return [];
    const result = await database.execute<PlaceRow>(sql`
      select p.id, p.name, p.basic_category, p.taxonomy_primary, p.address, p.locality, p.lat, p.lon,
        p.websites, p.socials, p.phones, p.emails, p.confidence, p.source_updated_at,
        ${primaryCategoryMatch(query)} as primary_match
      from places p
      where ${placesWhere(query)}
        and not exists (select 1 from leads l where l.user_id = ${userId} and l.overture_id = p.id)
      order by (cardinality(p.websites) > 0 or cardinality(p.socials) > 0) desc, p.confidence desc, p.id
      limit ${limit}`);
    return result.rows.map(toCandidate);
  },
});
