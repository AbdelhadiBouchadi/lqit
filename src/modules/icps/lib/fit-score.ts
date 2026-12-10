import type { LeadSourceKey } from "@/modules/lead-searches/constants";
import type { FitVerdict } from "@/modules/leads/constants";
import type { FitCriterionResult } from "@/modules/leads/schemas";

import {
  FIT_ALTERNATE_SECTOR_POINTS,
  FIT_CONFIDENCE_HIGH,
  FIT_CONFIDENCE_MID,
  FIT_LISTING_POINTS,
  FIT_POINTS,
  FIT_SCORE_MAX,
  FIT_VERDICT_POINTS,
  FIT_ZONE_MIN_INSIDE,
} from "../constants";

export type CategoryMatch = "primary" | "alternate";

export interface ListingInput {
  hasPhone: boolean;
  hasEmail: boolean;
  hasAddress: boolean;
  source: LeadSourceKey;
  confidence: number | null;
}

export interface FitInput extends ListingInput {
  categoryMatch: CategoryMatch;
  distanceKm: number | null;
  radiusKm: number;
  hasNotes: boolean;
  verdicts: { sector: FitVerdict; size: FitVerdict; notes: FitVerdict };
}

export interface FitScore {
  total: number;
  criteria: FitCriterionResult[];
}

// the category is ours to read; the model only lowers it when the business plainly isn't in the sector
export const sectorPoints = (match: CategoryMatch, verdict: FitVerdict) => {
  const base = match === "primary" ? FIT_POINTS.sector : FIT_ALTERNATE_SECTOR_POINTS;
  if (verdict === "no_match") return 0;
  if (verdict === "partial") return Math.min(base, FIT_ALTERNATE_SECTOR_POINTS);
  return base;
};

// an OSM top-up can sit outside the radius: it stays a lead, with no zone points
export const zonePoints = (distanceKm: number | null, radiusKm: number) => {
  if (distanceKm === null || radiusKm <= 0 || distanceKm > radiusKm) return 0;
  return Math.max(FIT_ZONE_MIN_INSIDE, Math.round(FIT_POINTS.zone * (1 - distanceKm / radiusKm)));
};

export const listingPoints = ({ hasPhone, hasEmail, hasAddress, source, confidence }: ListingInput) => {
  let points = 0;
  if (hasPhone) points += FIT_LISTING_POINTS.phone;
  if (hasEmail) points += FIT_LISTING_POINTS.email;
  if (hasAddress) points += FIT_LISTING_POINTS.address;
  if (source === "osm") points += FIT_LISTING_POINTS.osm;
  else if (confidence !== null && confidence >= FIT_CONFIDENCE_HIGH) points += FIT_LISTING_POINTS.confidenceHigh;
  else if (confidence !== null && confidence >= FIT_CONFIDENCE_MID) points += FIT_LISTING_POINTS.confidenceMid;
  return Math.min(points, FIT_POINTS.listing);
};

const verdictFromPoints = (points: number, max: number): FitVerdict => {
  if (points >= max) return "match";
  return points > 0 ? "partial" : "no_match";
};

export const fitScore = (input: FitInput): FitScore => {
  const sector = sectorPoints(input.categoryMatch, input.verdicts.sector);
  const zone = zonePoints(input.distanceKm, input.radiusKm);
  const listing = listingPoints(input);
  const size = FIT_VERDICT_POINTS.size[input.verdicts.size];
  const notesVerdict: FitVerdict = input.hasNotes ? input.verdicts.notes : "unknown";
  const notes = FIT_VERDICT_POINTS.notes[notesVerdict];

  const criteria: FitCriterionResult[] = [
    { key: "sector", verdict: verdictFromPoints(sector, FIT_POINTS.sector), params: { points: sector, match: input.categoryMatch } },
    {
      key: "zone",
      verdict: input.distanceKm === null ? "unknown" : input.distanceKm <= input.radiusKm ? "match" : "partial",
      params: input.distanceKm === null ? { points: zone } : { points: zone, km: Math.round(input.distanceKm * 10) / 10 },
    },
    {
      key: "listing",
      verdict: verdictFromPoints(listing, FIT_POINTS.listing - FIT_LISTING_POINTS.email),
      params: { points: listing, phone: Number(input.hasPhone), email: Number(input.hasEmail), address: Number(input.hasAddress) },
    },
    { key: "size", verdict: input.verdicts.size, params: { points: size } },
    { key: "notes", verdict: notesVerdict, params: { points: notes } },
  ];
  const total = Math.min(FIT_SCORE_MAX, sector + zone + listing + size + notes);
  return { total, criteria };
};
