import { describe, expect, it } from "vitest";

import { DEEP_ERROR_KEYS } from "../constants";
import { budgetBlock, type DeepBudgetCounts, elapsedSeconds, formatClock, pickBest, remainingAnalyses } from "./budget";
import { journalLine } from "./journal";
import { readDeepMetadata } from "./live-metadata";

const BUDGET: DeepBudgetCounts = {
  userToday: 0,
  userCap: 2,
  globalToday: 0,
  globalCap: 5,
  month: 8,
  monthCap: 20,
  browserSecondsMonth: 0,
  browserSecondsCap: 3000,
  sessionSeconds: 300,
};

describe("budget checks", () => {
  it("leaves the user's two analyses when nothing else is short", () => {
    expect(budgetBlock(BUDGET)).toBeNull();
    expect(remainingAnalyses(BUDGET)).toBe(2);
  });

  it("stops on the user's day first", () => {
    expect(budgetBlock({ ...BUDGET, userToday: 2 })).toBe(DEEP_ERROR_KEYS.userCap);
    expect(remainingAnalyses({ ...BUDGET, userToday: 2 })).toBe(0);
  });

  it("stops on the app's day, shared by every user", () => {
    expect(budgetBlock({ ...BUDGET, globalToday: 5 })).toBe(DEEP_ERROR_KEYS.globalCap);
    expect(remainingAnalyses({ ...BUDGET, globalToday: 4 })).toBe(1);
  });

  it("stops on the month's analyses", () => {
    expect(budgetBlock({ ...BUDGET, month: 20 })).toBe(DEEP_ERROR_KEYS.monthCap);
    expect(remainingAnalyses({ ...BUDGET, month: 19 })).toBe(1);
  });

  it("stops when one more session would pass the month's browser seconds", () => {
    expect(budgetBlock({ ...BUDGET, browserSecondsMonth: 2701 })).toBe(DEEP_ERROR_KEYS.monthBudget);
    expect(budgetBlock({ ...BUDGET, browserSecondsMonth: 2700 })).toBeNull();
    expect(remainingAnalyses({ ...BUDGET, browserSecondsMonth: 2500 })).toBe(1);
  });
});

describe("pickBest", () => {
  const at = (minute: number) => new Date(`2026-12-12T10:${String(minute).padStart(2, "0")}:00Z`);
  const leads = [
    { id: "a", score: 70, createdAt: at(1) },
    { id: "b", score: 86, createdAt: at(2) },
    { id: "c", score: 84, createdAt: at(3) },
    { id: "d", score: 84, createdAt: at(0) },
  ];

  it("takes the two best scores, the older lead on a tie", () => {
    expect(pickBest(leads, new Set()).map((lead) => lead.id)).toEqual(["b", "d"]);
  });

  it("skips leads already analysed and respects a smaller count", () => {
    expect(pickBest(leads, new Set(["b"]), 1).map((lead) => lead.id)).toEqual(["d"]);
    expect(pickBest(leads, new Set(), 0)).toEqual([]);
  });
});

describe("timer", () => {
  it("formats minutes and seconds", () => {
    expect(formatClock(134)).toBe("2:14");
    expect(formatClock(300)).toBe("5:00");
    expect(formatClock(-3)).toBe("0:00");
  });

  it("counts from the session start and stops at its limit", () => {
    const now = new Date("2026-12-12T10:02:14Z");
    expect(elapsedSeconds("2026-12-12T10:00:00Z", now, 300)).toBe(134);
    expect(elapsedSeconds(new Date("2026-12-12T09:50:00Z"), now, 300)).toBe(300);
    expect(elapsedSeconds(null, now, 300)).toBe(0);
  });
});

describe("journal lines", () => {
  it("reads a finding with its points or «déjà compté»", () => {
    expect(journalLine({ at: 65, kind: "finding", messageKey: "booking_broken", params: { points: 15, counted: false } })).toEqual({
      kind: "finding",
      finding: "booking_broken",
      points: 15,
      counted: false,
    });
    expect(journalLine({ at: 70, kind: "finding", messageKey: "link_broken", params: { points: 0, counted: true } })).toMatchObject({ counted: true });
  });

  it("turns booleans into yes/no for the sentence and drops unknown pauses", () => {
    expect(journalLine({ at: 2, kind: "check", messageKey: "contactPaths", params: { phone: true, whatsapp: false, email: null } })).toEqual({
      kind: "message",
      key: "contactPaths",
      values: { phone: "yes", whatsapp: "no" },
    });
    expect(journalLine({ at: 5, kind: "pause", messageKey: "bot_check", params: {} })).toEqual({ kind: "message", key: "pause.bot_check", values: {} });
    expect(journalLine({ at: 5, kind: "pause", messageKey: "something", params: {} })).toEqual({ kind: "unknown" });
  });
});

describe("readDeepMetadata", () => {
  it("parses what the run publishes and drops anything else", () => {
    expect(readDeepMetadata({ findings: [{ analysisId: "a", key: "no_https", points: 15, counted: false }], current: null })).toEqual({
      findings: [{ analysisId: "a", key: "no_https", points: 15, counted: false }],
      current: null,
    });
    expect(readDeepMetadata({ findings: [{ key: "not_a_finding" }] })).toEqual({});
    expect(readDeepMetadata(undefined)).toEqual({});
  });
});
