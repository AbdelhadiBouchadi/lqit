import { describe, expect, it } from "vitest";

import { RUN_DEADLINE_MS, RUN_STALE_MS } from "../constants";
import type { SearchProgress } from "../schemas";
import { buildPlacesQuery, CANDIDATES_PER_LEAD } from "./build-places-query";
import { aiRequestBudget, estimateSearch } from "./estimate-search";
import { rememberLiveToken, takeLiveToken } from "./live-token";
import { addEvent, closeProgress, currentStep, doneStepCount, finishStep, initialProgress, startStep, stepMessage, topUpMessage } from "./progress";
import { readRunMetadata } from "./run-metadata";
import { resolveStaleSearch, searchPhase } from "./run-state";
import { countsTowardCap, searchesUsedToday } from "./search-cap";

const NOW = new Date("2026-12-10T12:00:00Z");

describe("buildPlacesQuery", () => {
  it("joins the Overture categories and OSM tags of every sector, and one area per city", () => {
    const query = buildPlacesQuery(
      { sectors: ["cafe", "restaurant"], cities: ["casablanca", "mohammedia"], radiusKm: 10 },
      { targetCount: 20, minConfidence: 0.77 },
    );
    expect(query.categories).toEqual(["cafe", "coffee_shop", "tea_room", "restaurant", "casual_eatery"]);
    expect(query.osmTags).toContainEqual({ key: "amenity", value: "restaurant" });
    expect(query.areas.map((area) => area.cityKey)).toEqual(["casablanca", "mohammedia"]);
    expect(query.limit).toBe(20 * CANDIDATES_PER_LEAD);
    expect(query.minConfidence).toBe(0.77);
  });
});

describe("estimateSearch", () => {
  it("never spends more AI requests than half the target", () => {
    expect([10, 20, 30].map(aiRequestBudget)).toEqual([5, 10, 15]);
  });

  it("gives at least one minute and keeps the place count", () => {
    expect(estimateSearch({ targetCount: 10, placesCount: 480 })).toEqual({ placesCount: 480, aiRequests: 5, minutes: 3 });
    expect(estimateSearch({ targetCount: 20, placesCount: null }).minutes).toBeGreaterThanOrEqual(1);
  });
});

describe("search cap", () => {
  const row = (createdAt: string, status: "completed" | "failed" | "canceled" = "completed", counts = true) => ({
    createdAt: new Date(createdAt),
    status,
    countsTowardCap: counts,
  });

  it("a failed search and a completed one with no lead give the attempt back; a canceled one keeps it", () => {
    expect(countsTowardCap({ status: "failed", countsTowardCap: true })).toBe(false);
    expect(countsTowardCap({ status: "completed", countsTowardCap: false })).toBe(false);
    expect(countsTowardCap({ status: "canceled", countsTowardCap: true })).toBe(true);
  });

  it("counts by the Moroccan day, not the UTC one", () => {
    // July: Casablanca is UTC+1, so 00:30 on 11 July locally
    const now = new Date("2026-07-10T23:30:00Z");
    const rows = [
      row("2026-07-10T22:59:00Z"), // 23:59 on the 10th, yesterday
      row("2026-07-10T23:01:00Z"), // 00:01 on the 11th, today
      row("2026-07-10T23:10:00Z", "failed"),
      row("2026-07-10T23:20:00Z", "completed", false),
    ];
    expect(searchesUsedToday(rows, now)).toBe(1);
  });
});

describe("progress", () => {
  it("moves a step through running and done, and reports the running one", () => {
    let progress = startStep(initialProgress(), "prepare", NOW);
    expect(currentStep(progress)?.key).toBe("prepare");
    progress = finishStep(progress, "prepare", NOW, { categories: 3, radiusKm: 10 });
    expect(doneStepCount(progress)).toBe(1);
    expect(currentStep(progress)).toBeNull();
    expect(stepMessage(progress.steps[0]!)).toEqual({ key: "searches.run.messages.prepare", values: { categories: 3, radius: 10 } });
  });

  it("closing a run fails or skips the running step and skips the rest", () => {
    const running = startStep(finishStep(initialProgress(), "prepare", NOW), "query_places", NOW);
    const failed = closeProgress(running, NOW, "failed");
    expect(failed.steps.map((step) => step.status)).toEqual(["done", "failed", "skipped", "skipped", "skipped", "skipped"]);
    expect(closeProgress(running, NOW, "skipped").steps[1]?.status).toBe("skipped");
  });

  it("reading sites: nothing planned, nothing read and some read each keep their numbers", () => {
    const readSites = (status: "running" | "done", pagesRead: number, pagesPlanned: number) =>
      stepMessage({ key: "read_sites", status, params: { pagesRead, pagesPlanned } });
    expect(readSites("done", 0, 0)).toEqual({ key: "searches.run.messages.readSites", values: { read: 0, planned: 0 } });
    expect(readSites("running", 0, 8)).toEqual({ key: "searches.run.messages.readSites", values: { read: 0, planned: 8 } });
    expect(readSites("done", 1, 8)?.values).toEqual({ read: 1, planned: 8 });
  });

  it("saving with no lead before reads the zero count", () => {
    expect(stepMessage({ key: "save", status: "done", params: { existingLeads: 0 } })).toEqual({
      key: "searches.run.messages.save",
      values: { existing: 0 },
    });
    expect(stepMessage({ key: "save", status: "done", params: {} })?.values).toEqual({ existing: 0 });
  });

  it("a pending step has no line", () => {
    expect(stepMessage(initialProgress().steps[2]!)).toBeNull();
    // the error under a failed deep search says what happened; «Les 0 meilleurs leads» would not
    expect(stepMessage({ key: "deep_search", status: "failed", params: {} })).toBeNull();
  });

  it("an OSM top-up reads as info, an unavailable places table as the fallback line", () => {
    const progress: SearchProgress = addEvent(
      initialProgress(),
      { step: "query_places", type: "source_topup", from: "overture", to: "osm", reason: "fewPlaces", params: { found: 9, target: 20, added: 6 } },
      NOW,
    );
    expect(topUpMessage(progress.events[0]!)).toEqual({ key: "searches.run.messages.topUp", values: { found: 9, target: 20, added: 6 } });
    expect(topUpMessage({ ...progress.events[0]!, reason: "placesError" })?.key).toBe("searches.run.messages.placesError");
    expect(topUpMessage({ ...progress.events[0]!, type: "provider_fallback" })).toBeNull();
  });
});

describe("run state", () => {
  const active = (ageMs: number, triggerRunId: string | null = "run_1") => ({
    status: "running" as const,
    triggerRunId,
    updatedAt: new Date(NOW.getTime() - ageMs),
  });

  it("only asks Trigger.dev about a quiet row", () => {
    expect(searchPhase(active(1000), NOW)).toBe("fresh");
    expect(searchPhase(active(RUN_STALE_MS + 1), NOW)).toBe("check");
    expect(searchPhase(active(RUN_STALE_MS + 1, null), NOW)).toBe("noRun");
    expect(searchPhase(active(RUN_DEADLINE_MS + 1), NOW)).toBe("expired");
    expect(searchPhase({ ...active(RUN_DEADLINE_MS + 1), status: "completed" }, NOW)).toBe("settled");
  });

  it("ends a row only on proof its run is gone", () => {
    const stale = active(RUN_STALE_MS + 1);
    expect(resolveStaleSearch(stale, NOW, { kind: "unreachable" })).toBe("keep");
    expect(resolveStaleSearch(stale, NOW, { kind: "missing" })).toBe("failed");
    expect(resolveStaleSearch(stale, NOW, { kind: "found", status: "CANCELED", isCompleted: true, isSuccess: false })).toBe("canceled");
    expect(resolveStaleSearch(stale, NOW, { kind: "found", status: "EXECUTING", isCompleted: false, isSuccess: false })).toBe("keep");
    expect(resolveStaleSearch(stale, NOW, { kind: "found", status: "CRASHED", isCompleted: true, isSuccess: false })).toBe("failed");
  });
});

describe("run metadata", () => {
  it("parses what the task publishes and drops anything else", () => {
    const found = [{ name: "Café Atlas", neighbourhood: "Maârif", locality: "مكناس", cityKey: "meknes", score: 82, topSignal: "website_missing", isNew: true }];
    expect(readRunMetadata({ counters: { aiRequests: 2 }, found }).found).toEqual(found);
    // a run published before locality and cityKey existed still reads
    const older = { name: "Café Atlas", neighbourhood: null, score: 82, topSignal: null, isNew: true };
    expect(readRunMetadata({ found: [older] }).found).toEqual([{ ...older, locality: null, cityKey: null }]);
    expect(readRunMetadata({ found: [{ name: 1 }] })).toEqual({});
    expect(readRunMetadata(undefined)).toEqual({});
  });
});

describe("live token", () => {
  it("hands a token over once it was remembered, until it expires", () => {
    rememberLiveToken("s1", { runId: "run_1", publicAccessToken: "tok" }, 0);
    expect(takeLiveToken("s1", 1000)).toEqual({ runId: "run_1", publicAccessToken: "tok" });
    expect(takeLiveToken("s1", 11 * 60_000)).toBeNull();
    expect(takeLiveToken("unknown")).toBeNull();
  });
});
