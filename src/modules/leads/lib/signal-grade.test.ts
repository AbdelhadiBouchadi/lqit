import { describe, expect, it } from "vitest";

import { compareSignals, signalGrade, signalPointsState, slowSeconds, type StoredSignal } from "./signal-grade";

const signal = (kind: StoredSignal["kind"], points: number, params: StoredSignal["params"] = {}): StoredSignal => ({ kind, points, params });

describe("signalGrade", () => {
  it("reads the slow band", () => {
    expect(signalGrade(signal("website_slow", 0, { band: "poor", ms: 6800 }))).toBe(20);
    expect(signalGrade(signal("website_slow", 0, { band: "fair", ms: 3100 }))).toBe(10);
  });

  it("grades a social page by link page, then number of networks", () => {
    expect(signalGrade(signal("social_only", 0, { linkInBio: true }))).toBe(20);
    expect(signalGrade(signal("social_only", 0, { siteOnly: true }))).toBe(20);
    expect(signalGrade(signal("social_only", 0, { networks: 2 }))).toBe(15);
    expect(signalGrade(signal("social_only", 0, { networks: 1 }))).toBe(10);
  });

  it("keeps the flat signals at their full points", () => {
    expect(signalGrade(signal("website_missing", 0))).toBe(40);
    expect(signalGrade(signal("website_broken", 0))).toBe(35);
    expect(signalGrade(signal("website_no_https", 0))).toBe(15);
  });
});

describe("signalPointsState", () => {
  it("shows the points a signal added", () => {
    const slow = signal("website_slow", 10, { band: "fair" });
    expect(signalPointsState(slow, [slow])).toEqual({ kind: "points", points: 10 });
  });

  it("says «déjà compté» for the smaller half of the exclusive pair", () => {
    const missing = signal("website_missing", 40);
    const broken = signal("website_broken", 0);
    expect(signalPointsState(broken, [missing, broken])).toEqual({ kind: "counted" });
  });

  it("says «non recherché» for a signal the profile doesn't want", () => {
    const https = signal("website_no_https", 0);
    expect(signalPointsState(https, [https])).toEqual({ kind: "unwanted" });
    const broken = signal("website_broken", 0);
    expect(signalPointsState(broken, [broken, signal("website_missing", 0)])).toEqual({ kind: "unwanted" });
  });
});

describe("compareSignals", () => {
  it("sorts by points, then by grade", () => {
    const sorted = [signal("website_no_https", 0), signal("website_slow", 20, { band: "poor" }), signal("website_missing", 0)].sort(compareSignals);
    expect(sorted.map((item) => item.kind)).toEqual(["website_slow", "website_missing", "website_no_https"]);
  });
});

describe("slowSeconds", () => {
  it("rounds milliseconds to a tenth of a second", () => {
    expect(slowSeconds({ ms: 6840 })).toBe(6.8);
    expect(slowSeconds({})).toBeNull();
  });
});
