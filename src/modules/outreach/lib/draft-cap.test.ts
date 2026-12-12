import { describe, expect, it } from "vitest";

import { DRAFT_DEADLINE_MS } from "../constants";
import { canClaimDraft, claimedState, draftsLeftToday, givenBackState, isLostDraft } from "./draft-cap";

const CAP = 10;

describe("draft cap", () => {
  it("starts a new day from the full cap", () => {
    expect(draftsLeftToday({ day: "2026-12-10", count: 10 }, "2026-12-11", CAP)).toBe(10);
    expect(claimedState({ day: "2026-12-10", count: 10 }, "2026-12-11")).toEqual({ day: "2026-12-11", count: 1 });
  });

  it("refuses the eleventh draft of the day", () => {
    expect(canClaimDraft({ day: "2026-12-11", count: 9 }, "2026-12-11", CAP)).toBe(true);
    expect(canClaimDraft({ day: "2026-12-11", count: 10 }, "2026-12-11", CAP)).toBe(false);
    expect(draftsLeftToday({ day: "2026-12-11", count: 12 }, "2026-12-11", CAP)).toBe(0);
  });

  it("gives a failed draft back once, to the day that spent it", () => {
    const spent = claimedState({ day: "2026-12-11", count: 3 }, "2026-12-11");
    expect(givenBackState(spent, "2026-12-11")).toEqual({ day: "2026-12-11", count: 3 });
    expect(givenBackState({ day: "2026-12-12", count: 1 }, "2026-12-11")).toEqual({ day: "2026-12-12", count: 1 });
    expect(givenBackState({ day: "2026-12-11", count: 0 }, "2026-12-11").count).toBe(0);
  });

  it("calls a drafting row lost past its deadline only", () => {
    const now = new Date("2026-12-11T10:00:00Z");
    const fresh = new Date(now.getTime() - DRAFT_DEADLINE_MS + 1000);
    const old = new Date(now.getTime() - DRAFT_DEADLINE_MS - 1000);
    expect(isLostDraft({ status: "drafting", updatedAt: fresh }, now)).toBe(false);
    expect(isLostDraft({ status: "drafting", updatedAt: old }, now)).toBe(true);
    expect(isLostDraft({ status: "ready", updatedAt: old }, now)).toBe(false);
  });
});
