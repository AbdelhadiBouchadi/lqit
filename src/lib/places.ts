import "server-only";

import { sql, type SQL } from "drizzle-orm";

import { db } from "@/database";
import type { BoundingBox } from "@/lib/geo";

export interface PlacesArea {
  cityKey: string;
  lat: number;
  lon: number;
  radiusKm: number;
  box: BoundingBox;
}

export interface PlacesQuery {
  categories: string[];
  osmTags: { key: string; value: string | null }[];
  areas: PlacesArea[];
  minConfidence: number;
  limit: number;
}

const textArray = (values: readonly string[]) => sql`array[${sql.join(values.map((value) => sql`${value}`), sql`, `)}]::text[]`;

const distanceKm = (area: PlacesArea) =>
  sql`2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(p.lat - ${area.lat}) / 2), 2)
    + cos(radians(${area.lat})) * cos(radians(p.lat)) * power(sin(radians(p.lon - ${area.lon}) / 2), 2)
  )))`;

// the box uses the (lat, lon) index, the exact distance only runs on what's inside it
const inArea = (area: PlacesArea) =>
  sql`(p.lat between ${area.box.minLat} and ${area.box.maxLat}
    and p.lon between ${area.box.minLon} and ${area.box.maxLon}
    and ${distanceKm(area)} <= ${area.radiusKm})`;

// true when the place's own category is in the profile; false when only an alternate one is
export const primaryCategoryMatch = (query: PlacesQuery): SQL => {
  const categories = textArray(query.categories);
  return sql`(p.basic_category = any(${categories}) or p.taxonomy_primary = any(${categories}))`;
};

export const placesWhere = (query: PlacesQuery): SQL => {
  const categories = textArray(query.categories);
  return sql`(${sql.join(query.areas.map(inArea), sql` or `)})
    and (${primaryCategoryMatch(query)} or p.taxonomy_alternates && ${categories})
    and p.confidence >= ${query.minConfidence}
    and coalesce(p.operating_status, 'open') not in ('permanently_closed', 'temporarily_closed')`;
};

// «≈ 480 lieux dans la zone»: same filters, no limit, no per-user exclusion
export const countPlaces = async (query: PlacesQuery, database = db) => {
  if (query.areas.length === 0 || query.categories.length === 0) return 0;
  const result = await database.execute<{ count: number }>(
    sql`select count(*)::int as count from places p where ${placesWhere(query)}`,
  );
  return Number(result.rows[0]?.count ?? 0);
};
