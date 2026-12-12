import { type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

// every where clause the router builds, rendered, so a test can see whose rows it reads
const wheres: SQL[] = vi.hoisted(() => []);

// user B owns nothing: every read finds no row, every guarded write touches none
const db = vi.hoisted(() => {
  const chain = (result: unknown): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) => {
        if (prop === "then") return (ok: (value: unknown) => unknown) => Promise.resolve(result).then(ok);
        return (...args: unknown[]) => {
          if (prop === "where") wheres.push(args[0] as SQL);
          return chain(result);
        };
      },
    });
  const finder = {
    findFirst: async ({ where }: { where: SQL }) => {
      wheres.push(where);
      return undefined;
    },
    findMany: async ({ where }: { where: SQL }) => {
      wheres.push(where);
      return [];
    },
  };
  return {
    query: { deepAnalyses: finder, leads: finder, leadSearches: finder },
    select: () => chain([]),
    update: () => chain([]),
    insert: () => chain([]),
    delete: () => chain([]),
    execute: async () => ({ rows: [] }),
  };
});

vi.mock("@/database", () => ({ db }));
vi.mock("@/env", () => ({
  env: { DEEP_DAILY_CAP_PER_USER: 2, DEEP_DAILY_CAP_GLOBAL: 5, DEEP_MONTHLY_CAP: 20, BROWSER_SECONDS_MONTHLY_CAP: 3000, DEEP_SESSION_SECONDS: 300 },
}));
vi.mock("@/lib/auth", () => ({ getSession: async () => null }));
vi.mock("@/lib/browserbase", () => ({ liveViewUrl: vi.fn(async () => "https://www.browserbase.com/devtools?secret"), releaseSession: vi.fn() }));
vi.mock("@trigger.dev/sdk", () => ({ auth: { createPublicToken: vi.fn() }, runs: { cancel: vi.fn() }, tasks: { trigger: vi.fn() } }));

const { createCallerFactory } = await import("@/trpc/init");
const { deepSearchRouter } = await import("./procedures");

const caller = createCallerFactory(deepSearchRouter)({ session: { user: { id: "user-b" } } } as never);
const dialect = new PgDialect();
const scopedToB = () => wheres.every((where) => dialect.sqlToQuery(where).params.includes("user-b"));

describe("deep search procedures, called by another user", () => {
  it("sees no batch, no live token and no live view", async () => {
    wheres.length = 0;
    await expect(caller.getBatch({ batchId: "batch-of-a" })).resolves.toBeNull();
    await expect(caller.getLatestBatch({ searchId: "search-of-a" })).resolves.toBeNull();
    await expect(caller.getLiveToken({ batchId: "batch-of-a" })).resolves.toBeNull();
    await expect(caller.getLiveView({ analysisId: "analysis-of-a" })).resolves.toBeNull();
    expect(wheres.length).toBeGreaterThan(0);
    expect(scopedToB()).toBe(true);
  });

  it("can't take over, hand back, skip or stop someone else's analysis", async () => {
    wheres.length = 0;
    for (const call of [caller.takeOver, caller.handBack, caller.skip]) {
      await expect(call({ analysisId: "analysis-of-a" })).rejects.toMatchObject({ code: "CONFLICT", message: "errors.deep.notActive" });
    }
    await expect(caller.stop({ batchId: "batch-of-a" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(scopedToB()).toBe(true);
  });

  it("can't start an analysis of someone else's lead or search", async () => {
    wheres.length = 0;
    await expect(caller.start({ leadIds: ["lead-of-a"] })).rejects.toMatchObject({ code: "NOT_FOUND", message: "errors.deep.notFound" });
    await expect(caller.startBest({ searchId: "search-of-a" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(scopedToB()).toBe(true);
  });
});
