import { describe, expect, it } from "vitest";

import { FIT_POINTS, FIT_SCORE_MAX } from "../constants";
import { type FitInput, fitScore, listingPoints, sectorPoints, zonePoints } from "./fit-score";
import { needScore } from "./need-score";

const input = (overrides: Partial<FitInput> = {}): FitInput => ({
  categoryMatch: "primary",
  distanceKm: 2,
  radiusKm: 10,
  hasPhone: true,
  hasEmail: false,
  hasAddress: true,
  source: "overture",
  confidence: 0.8,
  hasNotes: true,
  verdicts: { sector: "match", size: "unknown", notes: "unknown" },
  ...overrides,
});

const points = (result: ReturnType<typeof fitScore>) => Object.fromEntries(result.criteria.map((c) => [c.key, c.params?.points]));

describe("fitScore", () => {
  it("splits the 40 fit points over five criteria", () => {
    expect(Object.values(FIT_POINTS).reduce((sum, value) => sum + value, 0)).toBe(FIT_SCORE_MAX);
  });

  it("sector: own category 12, an alternate one 6, lowered by the model's no_match or partial", () => {
    expect(sectorPoints("primary", "match")).toBe(12);
    expect(sectorPoints("primary", "unknown")).toBe(12);
    expect(sectorPoints("alternate", "match")).toBe(6);
    expect(sectorPoints("primary", "partial")).toBe(6);
    expect(sectorPoints("alternate", "partial")).toBe(6);
    expect(sectorPoints("primary", "no_match")).toBe(0);
  });

  it("zone: falls with distance, at least 2 inside the radius, 0 outside it", () => {
    expect(zonePoints(0, 10)).toBe(10);
    expect(zonePoints(2, 10)).toBe(8);
    expect(zonePoints(9, 10)).toBe(2);
    expect(zonePoints(10, 10)).toBe(2);
    expect(zonePoints(10.5, 10)).toBe(0);
    expect(zonePoints(null, 10)).toBe(0);
  });

  it("listing: phone 3, e-mail 2, address 1, confidence up to 2, an OSM place 1, never above 8", () => {
    const base = { hasPhone: false, hasEmail: false, hasAddress: false, source: "overture" as const, confidence: 0.3 };
    expect(listingPoints(base)).toBe(0);
    expect(listingPoints({ ...base, confidence: 0.5 })).toBe(1);
    expect(listingPoints({ ...base, confidence: 0.77 })).toBe(2);
    expect(listingPoints({ ...base, source: "osm", confidence: null })).toBe(1);
    expect(listingPoints({ hasPhone: true, hasEmail: true, hasAddress: true, source: "overture", confidence: 0.95 })).toBe(8);
  });

  it("size and notes come from the model's verdicts; a profile with no notes gives 3", () => {
    const sizes = (["match", "partial", "unknown", "no_match"] as const).map(
      (size) => points(fitScore(input({ verdicts: { sector: "match", size, notes: "match" } }))).size,
    );
    expect(sizes).toEqual([5, 3, 2, 0]);
    expect(points(fitScore(input({ verdicts: { sector: "match", size: "match", notes: "no_match" } }))).notes).toBe(0);
    const noNotes = fitScore(input({ hasNotes: false, verdicts: { sector: "match", size: "match", notes: "no_match" } }));
    expect(points(noNotes).notes).toBe(3);
    expect(noNotes.criteria.find((c) => c.key === "notes")?.verdict).toBe("unknown");
  });

  it("an OSM top-up outside the radius stays a lead with no zone points", () => {
    const result = fitScore(input({ source: "osm", confidence: null, distanceKm: 14 }));
    expect(result.criteria.find((c) => c.key === "zone")).toMatchObject({ verdict: "partial", params: { points: 0, km: 14 } });
  });

  it("stores five criteria, each with its points, adding up to the total", () => {
    const result = fitScore(input());
    expect(result.criteria.map((c) => c.key)).toEqual(["sector", "zone", "listing", "size", "notes"]);
    expect(result.criteria.reduce((sum, c) => sum + Number(c.params?.points), 0)).toBe(result.total);
  });

  // the three cases worked out for the Meknès café profile
  it("café 2 km out, own category, phone and address, Facebook only: 31 + 50 = 81", () => {
    const fit = fitScore(input());
    const need = needScore([{ kind: "website_missing", points: 40 }, { kind: "social_only", points: 10 }], ["website_missing", "social_only"]);
    expect(points(fit)).toEqual({ sector: 12, zone: 8, listing: 6, size: 2, notes: 3 });
    expect(fit.total + need.total).toBe(81);
  });

  it("the same with Instagram too and an e-mail: 33 + 55 = 88", () => {
    const fit = fitScore(input({ hasEmail: true }));
    const need = needScore([{ kind: "website_missing", points: 40 }, { kind: "social_only", points: 15 }], ["website_missing", "social_only"]);
    expect(fit.total + need.total).toBe(88);
  });

  it("an alternate category 9 km out, no phone, confidence 0.55: 15 + 50 = 65", () => {
    const fit = fitScore(input({ categoryMatch: "alternate", distanceKm: 9, hasPhone: false, confidence: 0.55 }));
    expect(points(fit)).toEqual({ sector: 6, zone: 2, listing: 2, size: 2, notes: 3 });
    expect(fit.total + 50).toBe(65);
  });
});
