import type { LeadSourceKey } from "@/modules/lead-searches/constants";
import type { OsmElementType } from "@/modules/leads/constants";

import type { PlacesQuery } from "@/lib/places";
import type { CategoryMatch } from "@/modules/icps/lib/fit-score";

// one shape for both sources, so dedupe and the later steps never ask where a place came from
export interface CandidatePlace {
  source: LeadSourceKey;
  overtureId: string | null;
  osmType: OsmElementType | null;
  osmId: number | null;
  name: string;
  category: string | null;
  // OSM places are found by their own tag, so they are always "primary"
  categoryMatch: CategoryMatch;
  address: string | null;
  locality: string | null;
  lat: number;
  lon: number;
  websites: string[];
  socials: string[];
  phones: string[];
  emails: string[];
  confidence: number | null;
  updatedAt: Date | null;
}

export interface LeadSource {
  key: LeadSourceKey;
  search(query: PlacesQuery, limit: number): Promise<CandidatePlace[]>;
}
