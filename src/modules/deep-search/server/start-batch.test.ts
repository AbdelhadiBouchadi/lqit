import { type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as DeepCaps from "@/lib/deep-caps";

const dialect = new PgDialect();
const text = (query: SQL) => dialect.sqlToQuery(query).sql.replace(/\s+/g, " ");

// every statement the start sends, rendered; the admission answers as the test says
const state = vi.hoisted(() => ({
  statements: [] as string[],
  params: [] as unknown[][],
  admission: { month: true, day: true, inserted: 2, user_ok: true } as Record<string, unknown>,
  updates: [] as { set: Record<string, unknown>; where: unknown }[],
  // statements sent together, as one transaction
  batches: [] as string[][],
  runIdFails: false,
  deletes: 0,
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
    chain.then = (ok: (value: unknown) => unknown, fail?: (error: unknown) => unknown) => {
      if (kind === "delete") state.deletes++;
      if (kind === "update" && "triggerRunId" in record.set && state.runIdFails) return Promise.reject(new Error("connection reset")).then(ok, fail);
      return Promise.resolve([]).then(ok, fail);
    };
    return chain;
  };
  const execute = vi.fn(async (query: SQL) => {
    const sql = text(query);
    state.statements.push(sql);
    state.params.push(dialect.sqlToQuery(query).params);
    if (sql.includes("inserted as (")) return { rows: [state.admission] };
    return { rows: [{ total: 0 }] };
  });
  return {
    db: {
      execute,
      // the items were rendered when db.execute built them, just before the batch
      batch: vi.fn(async (items: Promise<unknown>[]) => {
        state.batches.push(state.statements.slice(-items.length));
        return Promise.all(items);
      }),
      update: () => builder("update"),
      delete: () => builder("delete"),
    },
  };
});
vi.mock("@/database/schema", async (original) => original());
vi.mock("@/env", () => ({ env: {} }));
// the real day predicate, so the admission renders the same SQL the app sends
vi.mock("@/lib/deep-caps", async (original) => ({
  ...(await original<typeof DeepCaps>()),
  deepCaps: () => ({ userCap: 2, globalCap: 5, monthCap: 20, browserSecondsCap: 3000, sessionSeconds: 300 }),
}));
const trigger = vi.hoisted(() => vi.fn());
vi.mock("@trigger.dev/sdk", () => ({ tasks: { trigger } }));

const { startDeepBatch, admitSql } = await import("./start-batch");

const start = () => startDeepBatch({ userId: "u1", searchId: "s1", leadIds: ["l1", "l2"], now: new Date("2026-12-12T10:00:00Z") });
const settles = () => state.statements.filter((sql) => sql.startsWith("with moved as ("));

describe("startDeepBatch", () => {
  beforeEach(() => {
    state.statements.length = 0;
    state.params.length = 0;
    state.updates.length = 0;
    state.batches.length = 0;
    state.admission = { month: true, day: true, inserted: 2, user_ok: true };
    state.runIdFails = false;
    state.deletes = 0;
    trigger.mockReset();
    trigger.mockResolvedValue({ id: "run_1", publicAccessToken: "token" });
  });

  it("claims the units and inserts the rows in one statement, dated with the claim's time", async () => {
    await start();
    const admission = state.statements.find((sql) => sql.includes("inserted as ("))!;
    expect(admission).toMatch(/^with u as \(.*m as \(.*d as \(.*inserted as \( insert into deep_analyses .* where exists \(select 1 from d\)/);
    const params = state.params[state.statements.indexOf(admission)]!;
    expect(params).toContain("2026-12-12T10:00:00.000Z");
    expect(params).toEqual(expect.arrayContaining(["deep_search", "deep_search:month", "2026-12-12", 2, 5, 20]));
  });

  it("admits under the user's own lock, in one transaction with the admission", async () => {
    await start();
    expect(state.batches).toHaveLength(1);
    const [lock, admission] = state.batches[0]!;
    expect(lock).toBe("select pg_advisory_xact_lock(hashtextextended($1, 0))");
    expect(state.params[state.statements.indexOf(lock!)]).toEqual(["deep-start:u1"]);
    expect(admission).toContain("inserted as (");
  });

  it("gives the month back when the day refused, and inserts nothing", async () => {
    state.admission = { month: true, day: false, inserted: 0, user_ok: true };
    await expect(start()).rejects.toMatchObject({ key: "errors.deep.globalCap", kind: "cap" });
    expect(state.statements.some((sql) => sql.startsWith("update quota_usage") && !sql.includes(" or "))).toBe(true);
    expect(settles()).toHaveLength(0);
  });

  it("refuses with the user's cap when the admission's own count says the day is full, moving nothing", async () => {
    state.admission = { month: false, day: false, inserted: 0, user_ok: false };
    await expect(start()).rejects.toMatchObject({ key: "errors.deep.userCap", kind: "cap" });
    expect(settles()).toHaveLength(0);
    expect(state.statements.some((sql) => sql.startsWith("update quota_usage"))).toBe(false);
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

  it("keeps a batch its run accepted when the run id can't be saved, and says so in the logs", async () => {
    state.runIdFails = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(start()).resolves.toMatchObject({ runId: "run_1", publicAccessToken: "token" });
    expect(settles()).toHaveLength(0);
    expect(state.deletes).toBe(0);
    expect(warn).toHaveBeenCalledWith("deep batch run id not saved", expect.objectContaining({ error: "Error: connection reset" }));
    warn.mockRestore();
  });

  describe("the user's daily cap", () => {
    const admission = (userCap?: number, activeSearch = false) =>
      text(
        admitSql({
          userId: "u1",
          searchId: "s1",
          batchId: "b1",
          leadIds: ["l1", "l2"],
          now: new Date("2026-12-12T10:00:00Z"),
          caps: { globalCap: 5, monthCap: 20, ...(userCap === undefined ? {} : { userCap }) },
          activeSearch,
        }),
      );

    it("counts the user's committed rows in the statement itself, and the month's claim waits on that count", () => {
      const sql = admission(2);
      expect(sql).toMatch(/^with u as \(select count\(\*\)::int as n from deep_analyses where "deep_analyses"\."user_id" = \$\d+ and "deep_analyses"\."counts_toward_cap" and/);
      const month = sql.slice(sql.indexOf("m as ("), sql.indexOf("d as ("));
      expect(month).toContain("(select n from u) +");
      expect(sql).toMatch(/\(select n from u\) \+ \$\d+ <= \$\d+ as user_ok$/);
    });

    it("leaves the admission as it was without a user cap", () => {
      expect(admission()).not.toContain("u as (");
      expect(admission()).not.toContain("user_ok");
    });

    it("combines the active-search and user guards with and", () => {
      const sql = admission(2, true);
      expect(sql).toMatch(/^with p as \(.*\), u as \(/);
      const month = sql.slice(sql.indexOf("m as ("), sql.indexOf("d as ("));
      expect(month).toMatch(/\(exists \(select 1 from p\)\) and \(\(select n from u\) \+/);
    });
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
      state.admission = { month: false, day: false, inserted: 0, active: false, user_ok: true };
      await expect(startDeepBatch({ userId: "u1", searchId: "s1", leadIds: ["l1"], now: new Date("2026-12-12T10:00:00Z"), fromRun: true })).rejects.toMatchObject({
        key: "errors.deep.notActive",
      });
      expect(trigger).not.toHaveBeenCalled();
    });
  });
});
