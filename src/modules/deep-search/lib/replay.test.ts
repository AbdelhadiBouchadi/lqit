import { describe, expect, it } from "vitest";

import type { DeepStep } from "../schemas";
import { findingsAt, replayChapters, scoreAt, stepIndexAt } from "./replay";

const STEPS: DeepStep[] = [
  { at: 2, kind: "navigate", messageKey: "openSite", params: { host: "dar-mimouna.example" } },
  { at: 11, kind: "check", messageKey: "siteRead", params: { problem: "none" } },
  { at: 65, kind: "check", messageKey: "siteRead", params: { problem: "not_found" } },
  { at: 71, kind: "finding", messageKey: "booking_broken", params: { points: 15, counted: false } },
  { at: 104, kind: "check", messageKey: "contactPaths", params: { phone: true, whatsapp: false, email: false } },
  { at: 130, kind: "navigate", messageKey: "searchSocial", params: { query: "Dar Mimouna" } },
  { at: 151, kind: "navigate", messageKey: "openSocial", params: { network: "Instagram" } },
  { at: 214, kind: "check", messageKey: "summary", params: { before: 62, after: 77 } },
];

describe("replay time to journal row", () => {
  it("points at no row before the first one has come", () => {
    expect(stepIndexAt(STEPS, 0)).toBe(-1);
    expect(stepIndexAt(STEPS, 1.9)).toBe(-1);
  });

  it("points at the last row whose time has come, the boundary included", () => {
    expect(stepIndexAt(STEPS, 2)).toBe(0);
    expect(stepIndexAt(STEPS, 70.9)).toBe(2);
    expect(stepIndexAt(STEPS, 71)).toBe(3);
    expect(stepIndexAt(STEPS, 10_000)).toBe(STEPS.length - 1);
  });

  it("shows a finding and its provisional points only once the video reaches it", () => {
    expect(findingsAt("a", STEPS, 70)).toEqual([]);
    expect(findingsAt("a", STEPS, 72)).toEqual([{ analysisId: "a", key: "booking_broken", points: 15, counted: false }]);
    expect(scoreAt(STEPS, 70, 62, 77)).toBe(62);
    expect(scoreAt(STEPS, 72, 62, 77)).toBe(77);
  });

  it("ends on the bilan's own score", () => {
    expect(scoreAt(STEPS, 214, 62, 70)).toBe(70);
  });
});

describe("replay chapters", () => {
  it("mark the first step of each phase, in time order", () => {
    expect(replayChapters(STEPS)).toEqual([
      { key: "site", at: 2 },
      { key: "contact", at: 104 },
      { key: "social", at: 130 },
      { key: "summary", at: 214 },
    ]);
  });

  it("leave out a phase the analysis never reached", () => {
    expect(replayChapters(STEPS.slice(0, 4))).toEqual([{ key: "site", at: 2 }]);
  });
});
