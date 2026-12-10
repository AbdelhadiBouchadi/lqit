import { z } from "zod";

import type { OsmElementType } from "@/modules/leads/constants";

import type { CandidatePlace } from "../sources/types";
import type { PlacesArea } from "@/lib/places";

export const OVERPASS_TIMEOUT_S = 60;

const escapeValue = (value: string) => value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

// sector tags select, and a name is required to make a lead; no other tag ever filters
export const buildOverpassQuery = (tags: readonly { key: string; value: string | null }[], area: PlacesArea, limit: number) => {
  const radiusM = Math.round(area.radiusKm * 1000);
  const around = `(around:${radiusM},${area.lat},${area.lon})`;
  const selectors = tags.map(({ key, value }) =>
    value === null ? `  nwr["${escapeValue(key)}"]["name"]${around};` : `  nwr["${escapeValue(key)}"="${escapeValue(value)}"]["name"]${around};`,
  );
  return `[out:json][timeout:${OVERPASS_TIMEOUT_S}];\n(\n${selectors.join("\n")}\n);\nout center tags ${limit};`;
};

const elementSchema = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number().int(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).optional(),
});

export const overpassResponseSchema = z.object({ elements: z.array(z.unknown()) });

const pick = (tags: Record<string, string>, keys: readonly string[]) =>
  keys.flatMap((key) => (tags[key] ?? "").split(";")).map((value) => value.trim()).filter(Boolean);

const SITE_KEYS = ["website", "contact:website", "url"] as const;
const SOCIAL_KEYS = ["contact:facebook", "facebook", "contact:instagram", "instagram", "contact:tiktok"] as const;
const PHONE_KEYS = ["phone", "contact:phone", "contact:mobile", "mobile"] as const;
const EMAIL_KEYS = ["email", "contact:email"] as const;

// a bad element is skipped, never a reason to drop the whole answer
export const parseOverpassElements = (json: unknown, category: (tags: Record<string, string>) => string | null) => {
  const parsed = overpassResponseSchema.safeParse(json);
  if (!parsed.success) return [];
  return parsed.data.elements.flatMap((raw): CandidatePlace[] => {
    const element = elementSchema.safeParse(raw);
    if (!element.success) return [];
    const { type, id, tags = {} } = element.data;
    const lat = element.data.lat ?? element.data.center?.lat;
    const lon = element.data.lon ?? element.data.center?.lon;
    const name = tags.name?.trim();
    if (lat === undefined || lon === undefined || !name) return [];
    const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
    return [
      {
        source: "osm",
        overtureId: null,
        osmType: type satisfies OsmElementType,
        osmId: id,
        name,
        category: category(tags),
        categoryMatch: "primary",
        address: street || null,
        locality: tags["addr:city"] ?? null,
        lat,
        lon,
        websites: pick(tags, SITE_KEYS),
        socials: pick(tags, SOCIAL_KEYS),
        phones: pick(tags, PHONE_KEYS),
        emails: pick(tags, EMAIL_KEYS),
        confidence: null,
        updatedAt: null,
      },
    ];
  });
};
