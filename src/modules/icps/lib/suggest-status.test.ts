import { describe, expect, it } from "vitest";

import { DAILY_ICP_SUGGEST_CAP_PER_USER, SUGGEST_DEADLINE_MS, SUGGEST_POLL_MS, SUGGEST_SLOW_POLL_MS, SUGGEST_STALE_MS } from "../constants";
import {
  claimedCap,
  getSuggestRefusal,
  givenBackCap,
  resolveSuggestStatus,
  type RunCheck,
  shouldAutoSuggest,
  suggestPhase,
  suggestPollInterval,
  suggestsLeftToday,
  type SuggestRow,
} from "./suggest-status";
import { mapSuggestionRows } from "./suggestion-rows";

const NOW = new Date("2026-12-09T12:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const row = (patch: Partial<SuggestRow> = {}): SuggestRow => ({ status: "running", runId: "run_1", updatedAt: ago(10_000), ...patch });

const found = (status: string): RunCheck => {
  const failed = ["FAILED", "CRASHED", "SYSTEM_FAILURE", "EXPIRED", "TIMED_OUT"].includes(status);
  return { kind: "found", status, isCompleted: failed || status === "COMPLETED", isSuccess: status === "COMPLETED" };
};

const stale = row({ updatedAt: ago(SUGGEST_STALE_MS + 1) });

describe("suggestPhase", () => {
  it("leaves idle and failed rows alone", () => {
    expect(suggestPhase(row({ status: "idle", updatedAt: new Date(0) }), NOW)).toBe("settled");
    expect(suggestPhase(row({ status: "failed", updatedAt: new Date(0) }), NOW)).toBe("settled");
  });

  it("trusts a run younger than five minutes", () => {
    expect(suggestPhase(row(), NOW)).toBe("fresh");
  });

  it("asks Trigger.dev about an older run with an id", () => {
    expect(suggestPhase(stale, NOW)).toBe("check");
  });

  it("knows an older claim without an id never reached Trigger.dev", () => {
    expect(suggestPhase(row({ runId: null, updatedAt: ago(SUGGEST_STALE_MS + 1) }), NOW)).toBe("noRun");
  });

  it("stops asking once the ttl and maxDuration have both passed", () => {
    expect(suggestPhase(row({ updatedAt: ago(SUGGEST_DEADLINE_MS + 1) }), NOW)).toBe("expired");
  });
});

describe("resolveSuggestStatus", () => {
  it("keeps a fresh run running without a run check", () => {
    expect(resolveSuggestStatus(row(), NOW)).toBe("running");
  });

  it("fails a stale claim that has no run id", () => {
    expect(resolveSuggestStatus(row({ runId: null, updatedAt: ago(SUGGEST_STALE_MS + 1) }), NOW)).toBe("failed");
  });

  it("fails a run past its deadline without asking", () => {
    expect(resolveSuggestStatus(row({ updatedAt: ago(SUGGEST_DEADLINE_MS + 1) }), NOW)).toBe("failed");
  });

  it.each(["PENDING_VERSION", "QUEUED", "DELAYED", "DEQUEUED", "EXECUTING", "WAITING"])("keeps a %s run running", (status) => {
    expect(resolveSuggestStatus(stale, NOW, found(status))).toBe("running");
  });

  it.each(["FAILED", "CRASHED", "SYSTEM_FAILURE", "EXPIRED", "TIMED_OUT", "CANCELED"])("fails a %s run", (status) => {
    expect(resolveSuggestStatus(stale, NOW, found(status))).toBe("failed");
  });

  it("settles a completed run whose write was lost as idle", () => {
    expect(resolveSuggestStatus(stale, NOW, found("COMPLETED"))).toBe("idle");
  });

  it("fails a run Trigger.dev doesn't know (404)", () => {
    expect(resolveSuggestStatus(stale, NOW, { kind: "missing" })).toBe("failed");
  });

  it("keeps running on any other api error, to ask again on the next poll", () => {
    expect(resolveSuggestStatus(stale, NOW, { kind: "unreachable" })).toBe("running");
  });
});

describe("daily suggestion cap", () => {
  const today = "2026-12-09";

  it("starts the count again on a new Morocco day", () => {
    expect(claimedCap({ day: "2026-12-08", count: DAILY_ICP_SUGGEST_CAP_PER_USER }, today)).toEqual({ day: today, count: 1 });
    expect(suggestsLeftToday({ day: "2026-12-08", count: DAILY_ICP_SUGGEST_CAP_PER_USER }, today)).toBe(DAILY_ICP_SUGGEST_CAP_PER_USER);
    expect(getSuggestRefusal({ status: "idle", day: "2026-12-08", count: 3 }, today)).toBeNull();
  });

  it("counts each claim of the same day", () => {
    expect(claimedCap({ day: today, count: 1 }, today)).toEqual({ day: today, count: 2 });
    expect(claimedCap({ day: null, count: 0 }, today)).toEqual({ day: today, count: 1 });
  });

  it("refuses at the cap", () => {
    const atCap = { status: "idle" as const, day: today, count: DAILY_ICP_SUGGEST_CAP_PER_USER };
    expect(suggestsLeftToday(atCap, today)).toBe(0);
    expect(getSuggestRefusal(atCap, today)).toBe("dailyLimit");
  });

  it("names a running run before the cap", () => {
    expect(getSuggestRefusal({ status: "running", day: today, count: 3 }, today)).toBe("alreadyRunning");
  });

  it("gives an attempt back without going below zero", () => {
    expect(givenBackCap({ day: today, count: 3 })).toEqual({ day: today, count: 2 });
    expect(givenBackCap({ day: today, count: 0 })).toEqual({ day: today, count: 0 });
  });
});

describe("suggestPollInterval", () => {
  it("polls fast while the run is young", () => {
    expect(suggestPollInterval({ status: "running", runningSince: ago(10_000) }, NOW)).toBe(SUGGEST_POLL_MS);
  });

  it("slows down, but keeps polling, once the server checks with Trigger.dev", () => {
    expect(suggestPollInterval({ status: "running", runningSince: ago(SUGGEST_STALE_MS + 1) }, NOW)).toBe(SUGGEST_SLOW_POLL_MS);
  });

  it("stops only when the server says idle or failed", () => {
    expect(suggestPollInterval({ status: "idle", runningSince: null }, NOW)).toBe(false);
    expect(suggestPollInterval({ status: "failed", runningSince: null }, NOW)).toBe(false);
    expect(suggestPollInterval(undefined, NOW)).toBe(false);
  });
});

describe("shouldAutoSuggest", () => {
  it("starts on an empty idle first visit with attempts left", () => {
    expect(shouldAutoSuggest({ status: "idle", itemCount: 0, remainingToday: 3 })).toBe(true);
  });

  it.each([
    ["there are suggestions already", { status: "idle", itemCount: 1, remainingToday: 3 }],
    ["a run is going", { status: "running", itemCount: 0, remainingToday: 2 }],
    ["the last run failed", { status: "failed", itemCount: 0, remainingToday: 3 }],
    ["the cap is reached", { status: "idle", itemCount: 0, remainingToday: 0 }],
  ] as const)("doesn't start when %s", (_, state) => {
    expect(shouldAutoSuggest(state)).toBe(false);
  });
});

describe("mapSuggestionRows", () => {
  const profile = { status: "idle" as const, runId: null, updatedAt: NOW, confirmedAt: NOW, day: null, count: 0 };

  it("reads no profile as nothing", () => {
    expect(mapSuggestionRows([])).toEqual({ profile: null, items: [] });
  });

  it("drops the empty side of the left join", () => {
    expect(mapSuggestionRows([{ profile, icp: null }])).toEqual({ profile, items: [] });
  });

  it("keeps the items in the statement's order", () => {
    expect(mapSuggestionRows([{ profile, icp: { id: "a" } }, { profile, icp: { id: "b" } }])).toEqual({
      profile,
      items: [{ id: "a" }, { id: "b" }],
    });
  });
});
