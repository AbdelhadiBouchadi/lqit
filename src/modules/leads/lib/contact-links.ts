import { z } from "zod";

import type { OsmElementType } from "../constants";

// digits and one leading «+» only: nothing from the data can turn the link into something else
export const telHref = (phone: string): string | null => {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 6 || digits.length > 15) return null;
  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
};

const emailSchema = z.email();

export const mailtoHref = (email: string): string | null => {
  const trimmed = email.trim();
  return emailSchema.safeParse(trimmed).success ? `mailto:${trimmed}` : null;
};

const OSM_BASE = "https://www.openstreetmap.org";

// both sources open OpenStreetMap: an OSM lead its own object, an Overture lead a pin at its position
export const mapHref = ({
  lat,
  lon,
  osmType,
  osmId,
}: {
  lat: number | null;
  lon: number | null;
  osmType: string | null;
  osmId: number | null;
}): string | null => {
  const types: readonly OsmElementType[] = ["node", "way", "relation"];
  if (osmType && osmId !== null && types.includes(osmType as OsmElementType)) return `${OSM_BASE}/${osmType}/${osmId}`;
  if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const pin = `${lat.toFixed(6)}`;
  const pinLon = `${lon.toFixed(6)}`;
  return `${OSM_BASE}/?mlat=${pin}&mlon=${pinLon}#map=18/${pin}/${pinLon}`;
};

export type HighlightPart = { text: string; marked: boolean };

// the quote split around its highlight, for a React <mark>; a highlight not found in the quote marks nothing
export const splitHighlight = (excerpt: string, highlight: string | null): HighlightPart[] => {
  if (!highlight?.trim()) return [{ text: excerpt, marked: false }];
  const at = excerpt.toLowerCase().indexOf(highlight.toLowerCase());
  if (at < 0) return [{ text: excerpt, marked: false }];
  const end = at + highlight.length;
  return [
    { text: excerpt.slice(0, at), marked: false },
    { text: excerpt.slice(at, end), marked: true },
    { text: excerpt.slice(end), marked: false },
  ].filter((part) => part.text.length > 0);
};
