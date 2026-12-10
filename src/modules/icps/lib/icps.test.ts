import { describe, expect, it } from "vitest";

import { ICP_SECTORS, NEED_SIGNAL_KEYS, NEED_SIGNALS, type NeedSignalKey, SLOW_GRADES, SOCIAL_GRADES } from "../constants";
import { icpFormSchema, icpSuggestionsSchema, icpUpdateSchema } from "../schemas";
import { describeIcpQuery, formatTag, sameSearchArea } from "./describe-icp-query";
import { maxNeedScore, needScore } from "./need-score";

const VALID = {
  name: " Cafés à emporter, Casablanca ",
  sectors: ["cafe", "fast_food"],
  cities: ["casablanca"],
  radiusKm: 15,
  targetSize: "independent",
  wantedSignals: ["social_only", "website_missing"],
  aiSignals: false,
  excludes: "",
} as const;

const firstIssue = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe("describeIcpQuery", () => {
  it("lists the sectors, the area with its place count, then the sites", () => {
    expect(describeIcpQuery({ sectors: ["cafe", "fast_food", "cafe"], cities: ["casablanca"], radiusKm: 15, placesCount: 480 })).toEqual([
      { kind: "sectors", sectors: ["cafe", "fast_food"] },
      { kind: "area", radiusKm: 15, cities: ["casablanca"], placesCount: 480 },
      { kind: "sites" },
    ]);
  });

  it("keeps every line when the form is still empty", () => {
    expect(describeIcpQuery({ sectors: [], cities: [], radiusKm: 15, placesCount: null }).map((line) => line.kind)).toEqual([
      "sectors",
      "area",
      "sites",
    ]);
  });

  it("says the count is stale once the zone or sectors change", () => {
    const saved = { sectors: ["cafe"] as const, cities: ["rabat", "sale"] as const, radiusKm: 10 };
    expect(sameSearchArea(saved, { ...saved, cities: ["sale", "rabat"] })).toBe(true);
    expect(sameSearchArea(saved, { ...saved, radiusKm: 15 })).toBe(false);
    expect(sameSearchArea(saved, { ...saved, sectors: ["cafe", "bakery"] })).toBe(false);
  });
});

describe("needScore", () => {
  const ALL = NEED_SIGNAL_KEYS;
  const at = (kind: NeedSignalKey, points: number) => ({ kind, points });

  it("never adds a missing site and a broken one together, keeping the larger", () => {
    const score = needScore([at("website_missing", 40), at("website_broken", 35)], ALL);
    expect(score.total).toBe(40);
    expect(score.points).toEqual({ website_missing: 40, website_broken: 0 });
  });

  it("adds the grade a signal reached, not its maximum", () => {
    expect(needScore([at("website_missing", 40), at("social_only", 10)], ALL).total).toBe(50);
    expect(needScore([at("website_missing", 40), at("social_only", 15)], ALL).total).toBe(55);
    expect(needScore([at("website_slow", 10), at("website_no_https", 15)], ALL).total).toBe(25);
  });

  it("caps the need at 60", () => {
    expect(needScore([at("website_missing", 40), at("social_only", 20)], ALL).total).toBe(60);
    expect(needScore([at("website_broken", 35), at("website_slow", 20), at("website_no_https", 15)], ALL).total).toBe(60);
  });

  it("gives 0 points to a signal the profile doesn't want, and keeps it", () => {
    const score = needScore([at("website_missing", 40), at("social_only", 15)], ["social_only"]);
    expect(score.total).toBe(15);
    expect(score.points).toEqual({ website_missing: 0, social_only: 15 });
  });

  it("lets the broken site count when the missing one isn't wanted", () => {
    expect(needScore([at("website_missing", 40), at("website_broken", 35)], ["website_broken"]).total).toBe(35);
  });

  it("never lets a grade go past the signal's maximum", () => {
    expect(needScore([at("website_slow", 90)], ALL).points).toEqual({ website_slow: 20 });
    expect(needScore([at("website_slow", -5)], ALL).total).toBe(0);
  });

  it("gives the scoring panel the most a profile can reach, from the maximums", () => {
    expect(maxNeedScore(ALL)).toBe(60);
    expect(maxNeedScore(["website_slow", "website_no_https"])).toBe(35);
    expect(maxNeedScore(["website_missing", "website_broken"])).toBe(40);
    expect(maxNeedScore(["social_only"])).toBe(20);
  });

  it("keeps the approved maximums, with slow and social graded", () => {
    expect(NEED_SIGNALS.map((signal) => [signal.key, signal.points, signal.graded])).toEqual([
      ["website_missing", 40, false],
      ["website_broken", 35, false],
      ["website_slow", 20, true],
      ["website_no_https", 15, false],
      ["social_only", 20, true],
    ]);
    expect(SLOW_GRADES).toEqual({ poor: 20, fair: 10 });
    expect(SOCIAL_GRADES).toEqual({ linkInBio: 20, several: 15, one: 10 });
  });
});

describe("icpFormSchema", () => {
  it("trims, dedupes and turns an empty exclusion into null", () => {
    expect(icpFormSchema.parse({ ...VALID, sectors: ["cafe", "cafe"] })).toEqual({
      ...VALID,
      name: "Cafés à emporter, Casablanca",
      sectors: ["cafe"],
      wantedSignals: ["website_missing", "social_only"],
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
    [{ wantedSignals: [] }, "validation.icp.signalsMin"],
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
    wantedSignals: ["website_missing"],
    excludes: "",
    rationale: "Gobelets et pots imprimés.",
  };

  it("accepts keys from the allow-lists", () => {
    expect(icpSuggestionsSchema.safeParse({ suggestions: [suggestion] }).success).toBe(true);
  });

  it.each([
    ["a sector", { sectors: ["nightclub"] }],
    ["a city", { cities: ["paris"] }],
    ["a signal", { wantedSignals: ["review_complaints"] }],
    ["a size", { targetSize: "huge" }],
  ])("rejects %s outside the allow-list", (_, patch) => {
    expect(icpSuggestionsSchema.safeParse({ suggestions: [{ ...suggestion, ...patch }] }).success).toBe(false);
  });

  it("takes three suggestions at most", () => {
    expect(icpSuggestionsSchema.safeParse({ suggestions: Array(4).fill(suggestion) }).success).toBe(false);
  });
});

describe("allow-lists", () => {
  it("searches both spellings where the wiki keeps two", () => {
    const tagsOf = (key: string) => ICP_SECTORS.find((sector) => sector.key === key)?.tags.map(formatTag);
    expect(tagsOf("ice_cream")).toEqual(["amenity=ice_cream", "shop=ice_cream"]);
    expect(tagsOf("estate_agent")).toEqual(["office=estate_agent", "shop=estate_agent"]);
    expect(tagsOf("car_repair")).toEqual(["shop=car_repair"]);
    expect(tagsOf("gym")).toEqual(["leisure=fitness_centre"]);
  });

  it("has unique sector and signal keys", () => {
    expect(new Set(ICP_SECTORS.map((sector) => sector.key)).size).toBe(ICP_SECTORS.length);
    expect(new Set(NEED_SIGNAL_KEYS).size).toBe(NEED_SIGNALS.length);
  });

  it("gives every sector at least one Overture category, none shared by two sectors", () => {
    const all = ICP_SECTORS.flatMap((sector) => sector.overtureCategories);
    expect(ICP_SECTORS.every((sector) => sector.overtureCategories.length > 0)).toBe(true);
    expect(new Set(all).size).toBe(all.length);
  });
});
