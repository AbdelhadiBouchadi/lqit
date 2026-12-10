import { boundingBox } from "@/lib/geo";
import type { PlacesArea, PlacesQuery } from "@/lib/places";
import { getCity } from "@/lib/morocco-cities";
import { getSector } from "@/modules/icps/lib/describe-icp-query";

import type { IcpSnapshot } from "../schemas";

// twice the target: dedupe, closed places and the pre-rank all thin the list before scoring
export const CANDIDATES_PER_LEAD = 2;

export const buildPlacesQuery = (
  icp: Pick<IcpSnapshot, "sectors" | "cities" | "radiusKm">,
  { targetCount, minConfidence }: { targetCount: number; minConfidence: number },
): PlacesQuery => {
  const sectors = icp.sectors.flatMap((key) => getSector(key) ?? []);
  const categories = [...new Set(sectors.flatMap((sector): string[] => [...sector.overtureCategories]))];
  const osmTags = sectors.flatMap((sector): PlacesQuery["osmTags"] => [...sector.tags]);
  const areas = icp.cities.flatMap((key): PlacesArea[] => {
    const city = getCity(key);
    if (!city) return [];
    return [{ cityKey: city.key, lat: city.lat, lon: city.lon, radiusKm: icp.radiusKm, box: boundingBox(city, icp.radiusKm) }];
  });
  return { categories, osmTags, areas, minConfidence, limit: targetCount * CANDIDATES_PER_LEAD };
};
