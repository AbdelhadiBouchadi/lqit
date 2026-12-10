import type { CandidatePlace } from "../sources/types";
import { normalizeDomain, sortUrls } from "./classify-website";
import { haversineKm } from "@/lib/geo";

export const SAME_PLACE_KM = 0.05;

// words every listing adds in front of the name, in French, English and transliterated Darija
const NOISE = new Set(["le", "la", "les", "l", "the", "de", "du", "des", "d", "et", "and", "chez", "dar"]);

export const normalizeName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((word) => word && !NOISE.has(word))
    .join(" ");

export const ownDomain = (place: Pick<CandidatePlace, "websites">) => {
  const site = sortUrls(place.websites).ownSite;
  return site ? normalizeDomain(site.url) : null;
};

const samePlace = (a: CandidatePlace, b: CandidatePlace, aName: string, bName: string) =>
  aName !== "" && aName === bName && haversineKm(a, b) <= SAME_PLACE_KM;

// the first one wins, so callers pass Overture before OSM and the better-ranked row first
export const dedupePlaces = (places: readonly CandidatePlace[]): CandidatePlace[] => {
  const kept: { place: CandidatePlace; name: string }[] = [];
  const domains = new Set<string>();
  for (const place of places) {
    const name = normalizeName(place.name);
    const domain = ownDomain(place);
    if (domain && domains.has(domain)) continue;
    if (kept.some((other) => samePlace(other.place, place, other.name, name))) continue;
    kept.push({ place, name });
    if (domain) domains.add(domain);
  }
  return kept.map(({ place }) => place);
};
