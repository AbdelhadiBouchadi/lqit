import { type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dialect = new PgDialect();
const text = (query: SQL) => dialect.sqlToQuery(query).sql.replace(/\s+/g, " ");

// every statement the start sends, rendered; the admission answers as the test says
const state = vi.hoisted(() => ({
  statements: [] as string[],
  params: [] as unknown[][],
  admission: { month: true, day: true, inserted: 2 },
  userToday: 0,
  updates: [] as { set: Record<string, unknown>; where: unknown }[],
}));

vi.mock("@/database", () => {
  const builder = (kind: string) => {
    const chain: Record<string, unknown> = {};
    const record: { set: Record<string, unknown>; where: unknown } = { set: {}, where: null };
    chain.set = (values: Record<string, unknown>) => ((record.set = values), chain);
    chain.where = (where: unknown) => {
      record.where = where;
      if (kind === "update") state.updates.push(record);
      return chain;
    };
    chain.returning = () => chain;
    chain.getSQL = () => ({ queryChunks: [] });
    chain.then = (ok: (value: unknown) => unknown) => Promise.resolve([]).then(ok);
    return chain;
  };
  return {
    db: {
      execute: vi.fn(async (query: SQL) => {
        const sql = text(query);
        state.statements.push(sql);
        state.params.push(dialect.sqlToQuery(query).params);
        if (sql.includes("inserted as (")) return { rows: [state.admission] };
        return { rows: [{ total: 0 }] };
      }),
      update: () => builder("update"),
      delete: () => builder("delete"),
    },
  };
});
vi.mock("@/database/schema", async (original) => original());
vi.mock("@/lib/deep-caps", () => ({
  deepCaps: () => ({ userCap: 2, globalCap: 5, monthCap: 20, browserSecondsCap: 3000, sessionSeconds: 300 }),
  countUserDeepToday: vi.fn(async () => state.userToday),
}));
const trigger = vi.hoisted(() => vi.fn());
vi.mock("@trigger.dev/sdk", () => ({ tasks: { trigger } }));

const { startDeepBatch, DeepStartError, admitSql } = await import("./start-batch");
const { countUserDeepToday } = await import("@/lib/deep-caps");

const start = () => startDeepBatch({ userId: "u1", searchId: "s1", leadIds: ["l1", "l2"], now: new Date("2026-12-12T10:00:00Z") });
const settles = () => state.statements.filter((sql) => sql.startsWith("with moved as ("));

describe("startDeepBatch", () => {
  beforeEach(() => {
    state.statements.length = 0;
    state.params.length = 0;
    state.updates.length = 0;
    state.admission = { month: true, day: true, inserted: 2 };
    state.userToday = 0;
    trigger.mockReset();
    trigger.mockResolvedValue({ id: "run_1", publicAccessToken: "token" });
  });

  it("claims the units and inserts the rows in one statement, dated with the claim's time", async () => {
    await start();
    const admission = state.statements.find((sql) => sql.includes("inserted as ("))!;
    expect(admission).toMatch(/^with m as \(.*d as \(.*inserted as \( insert into deep_analyses .* where exists \(select 1 from d\)/);
    const params = state.params[state.statements.indexOf(admission)]!;
    expect(params).toContain("2026-12-12T10:00:00.000Z");
    expect(params).toEqual(expect.arrayContaining(["deep_search", "deep_search:month", "2026-12-12", 2, 5, 20]));
  });

  it("counts the user's day only up to its own rows", async () => {
    await start();
    expect(vi.mocked(countUserDeepToday)).toHaveBeenCalledWith("u1", expect.any(Date), { createdAt: new Date("2026-12-12T10:00:00Z"), batchId: expect.any(String) });
  });

  it("gives the month back when the day refused, and inserts nothing", async () => {
    state.admission = { month: true, day: false, inserted: 0 };
    await expect(start()).rejects.toMatchObject({ key: "errors.deep.globalCap", kind: "cap" });
    expect(state.statements.some((sql) => sql.startsWith("update quota_usage") && !sql.includes(" or "))).toBe(true);
    expect(settles()).toHaveLength(0);
  });

  it("deletes the batch and gives its units back in one statement when the user's day is full", async () => {
    state.userToday = 3;
    await expect(start()).rejects.toBeInstanceOf(DeepStartError);
    expect(settles()).toHaveLength(1);
    expect(trigger).not.toHaveBeenCalled();
  });

  it("settles only queued rows to failed when the trigger fails, and gives nothing back twice", async () => {
    trigger.mockRejectedValueOnce(new Error("trigger down"));
    await expect(start()).rejects.toMatchObject({ key: "errors.deep.startFailed", kind: "start" });
    expect(settles()).toHaveLength(1);
    expect(state.updates[0]?.set).toMatchObject({ status: "failed", errorKey: "errors.deep.startFailed", countsTowardCap: false });
  });

  it("saves the run id whatever status the worker has reached", async () => {
    await start();
    const saved = state.updates.find((update) => update.set.triggerRunId === "run_1")!;
    expect(dialect.sqlToQuery(saved.where as SQL).sql).not.toContain("status");
  });

  it("takes the batch back on a database error after the admission", async () => {
    vi.mocked(countUserDeepToday).mockRejectedValueOnce(new Error("connection reset"));
    await expect(start()).rejects.toThrow("connection reset");
    expect(settles()).toHaveLength(1);
  });

  describe("from a lead search run", () => {
    const admission = (activeSearch?: boolean) =>
      text(
        admitSql({
          userId: "u1",
          searchId: "s1",
          batchId: "b1",
          leadIds: ["l1"],
          now: new Date("2026-12-12T10:00:00Z"),
          caps: { globalCap: 5, monthCap: 20 },
          ...(activeSearch === undefined ? {} : { activeSearch }),
        }),
      );

    it("claims only while the search is still active, the month's claim included", () => {
      const sql = admission(true);
      expect(sql).toMatch(/^with p as \(select 1 from lead_searches where id = \$1 and user_id = \$2 and status in /);
      const month = sql.slice(sql.indexOf("m as ("), sql.indexOf("d as ("));
      expect(month).toContain("exists (select 1 from p)");
    });

    it("leaves the admission as it was without the flag", () => {
      expect(admission(false)).toBe(admission());
      expect(admission()).not.toContain("p as (");
    });

    it("refuses a batch whose search was canceled meanwhile", async () => {
      state.admission = { month: false, day: false, inserted: 0, active: false } as typeof state.admission;
      await expect(startDeepBatch({ userId: "u1", searchId: "s1", leadIds: ["l1"], now: new Date("2026-12-12T10:00:00Z"), fromRun: true })).rejects.toMatchObject({
        key: "errors.deep.notActive",
      });
      expect(trigger).not.toHaveBeenCalled();
    });
  });
});
