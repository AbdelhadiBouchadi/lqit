import { z } from "zod";

import type { OsmElementType } from "../constants";

const EXTENSION = /ext|poste|x|#|;/i;

// digits and one leading «+» only: nothing from the data can turn the link into something else. An extension
// is cut off, and a value with letters left is shown as text rather than dialled wrong
export const telHref = (phone: string): string | null => {
  const trimmed = phone.trim();
  const at = trimmed.search(EXTENSION);
  const number = at < 0 ? trimmed : trimmed.slice(0, at);
  if (/\p{L}/u.test(number)) return null;
  const digits = number.replace(/\D/g, "");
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

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// the quote split around its highlight, for a React <mark>; a highlight not found in the quote marks nothing.
// Matched on the original text: lowercasing can change a string's length («İ») and shift the mark
export const splitHighlight = (excerpt: string, highlight: string | null): HighlightPart[] => {
  if (!highlight?.trim()) return [{ text: excerpt, marked: false }];
  const match = new RegExp(escapeRegExp(highlight), "iu").exec(excerpt);
  if (!match) return [{ text: excerpt, marked: false }];
  const at = match.index;
  const end = at + match[0].length;
  return [
    { text: excerpt.slice(0, at), marked: false },
    { text: excerpt.slice(at, end), marked: true },
    { text: excerpt.slice(end), marked: false },
  ].filter((part) => part.text.length > 0);
};
