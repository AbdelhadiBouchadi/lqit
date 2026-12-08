import { describe, expect, it } from "vitest";

import { ICP_SECTORS, ICP_SIGNALS, SUGGEST_STALE_MS } from "../constants";
import { icpFormSchema, icpSuggestionsSchema, icpUpdateSchema, toIcpRow } from "../schemas";
import { applicableSignals, describeIcpQuery, formatSignalTags, pruneSignals } from "./describe-icp-query";
import { effectiveSuggestStatus } from "./suggest-status";

const VALID = {
  name: " Cafés à emporter, Casablanca ",
  sectors: ["cafe", "fast_food"],
  cities: ["casablanca"],
  radiusKm: 15,
  targetSize: "independent",
  signals: ["takeaway", "has_website"],
  excludes: "",
} as const;

const firstIssue = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe("describeIcpQuery", () => {
  it("lists the sector tags, the signals and the area", () => {
    expect(
      describeIcpQuery({ sectors: ["cafe", "fast_food"], cities: ["casablanca"], radiusKm: 15, signals: ["takeaway", "has_website"] }),
    ).toEqual([
      { kind: "sectors", tags: ["amenity=cafe", "amenity=fast_food"] },
      {
        kind: "signals",
        signals: [
          { key: "takeaway", tags: ["takeaway=yes"] },
          { key: "has_website", tags: ["website", "contact:website"] },
        ],
      },
      { kind: "area", radiusKm: 15, cities: ["casablanca"] },
    ]);
  });

  it("joins every tag of a multi-tag sector and drops duplicates", () => {
    const [sectors] = describeIcpQuery({ sectors: ["medical", "medical"], cities: [], radiusKm: 5, signals: [] });
    expect(sectors).toEqual({ kind: "sectors", tags: ["amenity=doctors", "amenity=dentist", "amenity=clinic"] });
  });

  it("leaves out the signals line when no signal applies", () => {
    const lines = describeIcpQuery({ sectors: ["cafe"], cities: ["rabat", "sale"], radiusKm: 10, signals: ["stars_3_4"] });
    expect(lines.map((line) => line.kind)).toEqual(["sectors", "area"]);
  });

  it("keeps the sectors and area lines when the form is still empty", () => {
    expect(describeIcpQuery({ sectors: [], cities: [], radiusKm: 15, signals: [] })).toEqual([
      { kind: "sectors", tags: [] },
      { kind: "area", radiusKm: 15, cities: [] },
    ]);
  });

  it("writes alternatives on one key as key=a|b", () => {
    const stars = ICP_SIGNALS.find((signal) => signal.key === "stars_3_4");
    expect(stars && formatSignalTags(stars.tags)).toEqual(["stars=3|4"]);
  });
});

describe("signal filtering by sector", () => {
  it("hides the stars signal outside hotels and guest houses", () => {
    expect(applicableSignals(["cafe"]).map((signal) => signal.key)).not.toContain("stars_3_4");
    expect(applicableSignals(["hotel"]).map((signal) => signal.key)).toContain("stars_3_4");
    expect(applicableSignals(["guest_house", "cafe"]).map((signal) => signal.key)).toContain("stars_3_4");
  });

  it("shows the general signals with no sector picked", () => {
    expect(applicableSignals([]).map((signal) => signal.key)).toEqual([
      "takeaway",
      "has_website",
      "opening_hours",
      "outdoor_seating",
      "delivery",
    ]);
  });

  it("keeps the allow-list's order whatever the click order", () => {
    expect(pruneSignals(["has_website", "takeaway"], ["cafe"])).toEqual(["takeaway", "has_website"]);
  });

  it("drops a hidden signal before saving", () => {
    expect(pruneSignals(["stars_3_4", "has_website"], ["bakery"])).toEqual(["has_website"]);
    expect(toIcpRow(icpFormSchema.parse({ ...VALID, signals: ["stars_3_4", "takeaway"] })).signals).toEqual(["takeaway"]);
  });
});

describe("icpFormSchema", () => {
  it("trims, dedupes and turns an empty exclusion into null", () => {
    expect(icpFormSchema.parse({ ...VALID, sectors: ["cafe", "cafe"] })).toEqual({
      ...VALID,
      name: "Cafés à emporter, Casablanca",
      sectors: ["cafe"],
      signals: ["takeaway", "has_website"],
      excludes: null,
    });
  });

  it.each([
    [{ sectors: [] }, "validation.icp.sectorsMin"],
    [{ sectors: ["cafe", "fast_food", "restaurant", "bakery", "pastry", "hotel"] }, "validation.icp.sectorsMax"],
    [{ cities: [] }, "validation.icp.citiesMin"],
    [{ cities: ["casablanca", "rabat", "sale", "mohammedia"] }, "validation.icp.citiesMax"],
    [{ radiusKm: 8 }, "validation.icp.radius"],
    [{ name: "  " }, "validation.required"],
    [{ excludes: "x".repeat(301) }, "validation.tooLong"],
  ])("refuses %j with %s", (patch, key) => {
    expect(firstIssue(icpFormSchema.safeParse({ ...VALID, ...patch }))).toBe(key);
  });

  it("counts five sectors and three cities after removing duplicates", () => {
    const result = icpFormSchema.safeParse({
      ...VALID,
      sectors: ["cafe", "fast_food", "restaurant", "bakery", "pastry", "cafe"],
      cities: ["casablanca", "rabat", "sale", "rabat"],
    });
    expect(result.success).toBe(true);
  });

  it("refuses a sector outside the allow-list", () => {
    expect(icpFormSchema.safeParse({ ...VALID, sectors: ["amenity=bar"] }).success).toBe(false);
  });

  it("needs an id to update", () => {
    expect(icpUpdateSchema.safeParse(VALID).success).toBe(false);
    expect(icpUpdateSchema.safeParse({ ...VALID, id: "abc" }).success).toBe(true);
  });
});

describe("icpSuggestionsSchema", () => {
  const suggestion = {
    name: "Glaciers, Casablanca",
    sectors: ["ice_cream"],
    cities: ["casablanca"],
    radiusKm: 15,
    targetSize: "independent",
    signals: ["has_website"],
    excludes: "",
    rationale: "Gobelets et pots imprimés.",
  };

  it("accepts keys from the allow-lists", () => {
    expect(icpSuggestionsSchema.safeParse({ suggestions: [suggestion] }).success).toBe(true);
  });

  it.each([
    ["a sector", { sectors: ["nightclub"] }],
    ["a city", { cities: ["paris"] }],
    ["a signal", { signals: ["wheelchair"] }],
    ["a size", { targetSize: "huge" }],
  ])("rejects %s outside the allow-list", (_, patch) => {
    expect(icpSuggestionsSchema.safeParse({ suggestions: [{ ...suggestion, ...patch }] }).success).toBe(false);
  });

  it("takes three suggestions at most", () => {
    expect(icpSuggestionsSchema.safeParse({ suggestions: Array(4).fill(suggestion) }).success).toBe(false);
  });
});

describe("allow-lists", () => {
  it("has unique sector and signal keys", () => {
    expect(new Set(ICP_SECTORS.map((sector) => sector.key)).size).toBe(ICP_SECTORS.length);
    expect(new Set(ICP_SIGNALS.map((signal) => signal.key)).size).toBe(ICP_SIGNALS.length);
  });
});

describe("effectiveSuggestStatus", () => {
  const now = new Date("2026-12-08T12:00:00Z");

  it("keeps a recent run running", () => {
    expect(effectiveSuggestStatus({ status: "running", updatedAt: new Date(now.getTime() - 10_000) }, now)).toBe("running");
  });

  it("reads a run silent for too long as failed", () => {
    expect(
      effectiveSuggestStatus({ status: "running", updatedAt: new Date(now.getTime() - SUGGEST_STALE_MS - 1) }, now),
    ).toBe("failed");
  });

  it("leaves idle and failed alone", () => {
    expect(effectiveSuggestStatus({ status: "idle", updatedAt: new Date(0) }, now)).toBe("idle");
    expect(effectiveSuggestStatus({ status: "failed", updatedAt: new Date(0) }, now)).toBe("failed");
  });
});
