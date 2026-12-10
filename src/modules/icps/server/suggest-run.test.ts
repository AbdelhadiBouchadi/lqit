import type * as TriggerSdk from "@trigger.dev/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SUGGEST_STALE_MS } from "../constants";
import { givenBackCap, type SuggestRow } from "../lib/suggest-status";

const retrieve = vi.hoisted(() => vi.fn());

vi.mock("@/database", () => ({ db: {} }));
vi.mock("@trigger.dev/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof TriggerSdk>();
  return { ...actual, runs: { retrieve } };
});

const { ApiError } = await import("@trigger.dev/sdk");
const { checkRun } = await import("@/lib/trigger-runs");
const { settleSuggestRun } = await import("./suggest-run");

const NOW = new Date("2026-12-09T12:00:00Z");
const STALE = new Date(NOW.getTime() - SUGGEST_STALE_MS - 1);

// a stand-in for business_profiles whose writes match like the real WHERE: still running, same run id
const fakeStore = (initial: SuggestRow & { count: number }) => {
  const state = { ...initial };
  const matches = (runId: string | null) => state.status === "running" && state.runId === runId;
  return {
    state,
    deps: {
      checkRun,
      markFailed: async (_userId: string, runId: string | null) => {
        if (!matches(runId)) return false;
        Object.assign(state, { status: "failed" }, givenBackCap({ day: null, count: state.count }));
        return true;
      },
      markIdle: async (_userId: string, runId: string | null) => {
        if (!matches(runId)) return false;
        state.status = "idle";
        return true;
      },
    },
  };
};

beforeEach(() => retrieve.mockReset());

describe("checkRun", () => {
  it("reads the sdk's helpers", async () => {
    retrieve.mockResolvedValue({ status: "EXECUTING", isCompleted: false, isSuccess: false });
    await expect(checkRun("run_1")).resolves.toEqual({ kind: "found", status: "EXECUTING", isCompleted: false, isSuccess: false });
  });

  it("tells a 404 from any other error", async () => {
    retrieve.mockRejectedValueOnce(new ApiError(404, undefined, "not found", {}));
    await expect(checkRun("run_1")).resolves.toEqual({ kind: "missing" });
    retrieve.mockRejectedValueOnce(new ApiError(503, undefined, "unavailable", {}));
    await expect(checkRun("run_1")).resolves.toEqual({ kind: "unreachable" });
    retrieve.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(checkRun("run_1")).resolves.toEqual({ kind: "unreachable" });
  });
});

describe("settleSuggestRun", () => {
  it("doesn't call Trigger.dev for a fresh run", async () => {
    const store = fakeStore({ status: "running", runId: "run_1", updatedAt: NOW, count: 1 });
    await expect(settleSuggestRun("u1", store.state, NOW, store.deps)).resolves.toBe("running");
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("writes nothing while the run is still queued", async () => {
    retrieve.mockResolvedValue({ status: "QUEUED", isCompleted: false, isSuccess: false });
    const store = fakeStore({ status: "running", runId: "run_1", updatedAt: STALE, count: 2 });
    await expect(settleSuggestRun("u1", store.state, NOW, store.deps)).resolves.toBe("running");
    expect(store.state).toMatchObject({ status: "running", count: 2 });
  });

  it("writes nothing when the api errors, to try again on the next poll", async () => {
    retrieve.mockRejectedValueOnce(new ApiError(503, undefined, "boom", {}));
    const store = fakeStore({ status: "running", runId: "run_1", updatedAt: STALE, count: 2 });
    await expect(settleSuggestRun("u1", store.state, NOW, store.deps)).resolves.toBe("running");
    expect(retrieve).toHaveBeenCalledTimes(1);
    expect(store.state).toMatchObject({ status: "running", count: 2 });
  });

  it("gives a failed run's attempt back once, however many polls see it", async () => {
    retrieve.mockResolvedValue({ status: "EXPIRED", isCompleted: true, isSuccess: false });
    const store = fakeStore({ status: "running", runId: "run_1", updatedAt: STALE, count: 3 });
    const seen = { ...store.state };
    await settleSuggestRun("u1", seen, NOW, store.deps);
    await settleSuggestRun("u1", seen, NOW, store.deps);
    expect(store.state).toMatchObject({ status: "failed", count: 2 });
  });

  it("doesn't give an attempt back for a success", async () => {
    retrieve.mockResolvedValue({ status: "COMPLETED", isCompleted: true, isSuccess: true });
    const store = fakeStore({ status: "running", runId: "run_1", updatedAt: STALE, count: 3 });
    await expect(settleSuggestRun("u1", store.state, NOW, store.deps)).resolves.toBe("idle");
    expect(store.state).toMatchObject({ status: "idle", count: 3 });
  });

  it("fails a claim whose trigger call never landed, without asking", async () => {
    const store = fakeStore({ status: "running", runId: null, updatedAt: STALE, count: 1 });
    await expect(settleSuggestRun("u1", store.state, NOW, store.deps)).resolves.toBe("failed");
    expect(retrieve).not.toHaveBeenCalled();
    expect(store.state).toMatchObject({ status: "failed", count: 0 });
  });

  it("never ends a newer run than the one it read", async () => {
    retrieve.mockResolvedValue({ status: "FAILED", isCompleted: true, isSuccess: false });
    const store = fakeStore({ status: "running", runId: "run_2", updatedAt: NOW, count: 2 });
    await settleSuggestRun("u1", { status: "running", runId: "run_1", updatedAt: STALE }, NOW, store.deps);
    expect(store.state).toMatchObject({ status: "running", runId: "run_2", count: 2 });
  });
});
