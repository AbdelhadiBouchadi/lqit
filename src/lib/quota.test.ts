import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/database", () => ({ db: {} }));

const { deepAnalyses } = await import("@/database/schema");
const { addQuotaSql, claimQuotaSql, monthKey, monthStartOf, monthTotalSql, releaseMonthSql, releaseQuotaSql, settleSql } = await import("./quota");

const dialect = new PgDialect();
const render = (query: Parameters<PgDialect["sqlToQuery"]>[0]) => {
  const { sql: text, params } = dialect.sqlToQuery(query);
  return { sql: text.replace(/\s+/g, " "), params };
};

describe("claimQuotaSql", () => {
  it("takes the month row first, and the day row only if the month accepted", () => {
    const { sql: text, params } = render(claimQuotaSql({ key: "deep_search", day: "2026-12-12", dailyCap: 5, monthlyCap: 20 }));
    const month = text.indexOf("m as (");
    const day = text.indexOf("d as (");
    expect(month).toBeGreaterThan(-1);
    expect(day).toBeGreaterThan(month);
    expect(text.slice(day)).toContain("where exists (select 1 from m)");
    expect(text).toContain("select exists (select 1 from m) as month, exists (select 1 from d) as day");
    expect(params).toEqual(expect.arrayContaining(["deep_search", "deep_search:month", "2026-12-12", "2026-12-01", "2027-01-01", 5, 20]));
  });

  it("re-checks each cap on the locked row when it already exists", () => {
    const { sql: text } = render(claimQuotaSql({ key: "deep_search", day: "2026-12-12", dailyCap: 5, monthlyCap: 20 }));
    expect(text.match(/on conflict \(day, key\) do update set count = quota_usage\.count \+ \$\d+, updated_at = now\(\) where quota_usage\.count \+ \$\d+ <= \$\d+/g)).toHaveLength(2);
  });

  it("starts a new month row from the month's day rows, so a month begun before the row existed still counts", () => {
    const { sql: text } = render(claimQuotaSql({ key: "deep_search", day: "2026-12-12", monthlyCap: 20 }));
    expect(text).toContain("select coalesce(sum(q.count), 0)::int from quota_usage q where q.key = $");
    expect(text).toContain("q.day < $");
  });

  it("still writes the month row for a key with no monthly cap, with no guard", () => {
    const { sql: text, params } = render(claimQuotaSql({ key: "browser_seconds", day: "2026-12-12", amount: 300 }));
    expect(params).toContain("browser_seconds:month");
    expect(text).not.toContain("<=");
  });
});

describe("release and add", () => {
  it("give units back on the day row and the month row in one statement, never below zero", () => {
    const { sql: text, params } = render(releaseQuotaSql({ key: "deep_search", day: "2026-12-12", amount: 2 }));
    expect(text).toContain("greatest(0, count -");
    expect(params).toEqual([2, "2026-12-12", "deep_search", "2026-12-01", "deep_search:month"]);
  });

  it("adds to the day row and the month row together", () => {
    const { sql: text, params } = render(addQuotaSql({ key: "browser_seconds", day: "2026-12-12", amount: 40 }));
    expect(text).toContain("union all");
    expect(params).toEqual(expect.arrayContaining(["browser_seconds", "browser_seconds:month", "2026-12-12", "2026-12-01", 40]));
  });

  it("gives the month back alone when the day refused", () => {
    expect(render(releaseMonthSql({ key: "deep_search", day: "2026-12-31", amount: 2 })).params).toEqual([2, "2026-12-01", "deep_search:month"]);
  });
});

describe("settleSql", () => {
  it("gives back one unit per moved row, on the Morocco day of its creation, day row and month row", () => {
    const moved = sql`update deep_analyses set status = 'failed' where id = ${"a1"} returning created_at`;
    const { sql: text, params } = render(settleSql({ key: "deep_search", moved }));
    expect(text).toContain("with moved as (update deep_analyses");
    expect(text).toContain("(created_at at time zone $");
    expect(text).toContain("count(*)::int as n from moved group by 1");
    expect(text).toContain("date_trunc('month', day)::date");
    expect(text).toContain("select * from moved");
    expect(params).toEqual(expect.arrayContaining(["a1", "Africa/Casablanca", "deep_search", "deep_search:month"]));
  });

  it("takes a drizzle update as it is, without the parentheses of a subquery", () => {
    const db = drizzle.mock();
    const moved = db
      .update(deepAnalyses)
      .set({ status: "failed" })
      .where(and(eq(deepAnalyses.id, "a1"), eq(deepAnalyses.userId, "u1")))
      .returning({ createdAt: deepAnalyses.createdAt });
    const { sql: text } = render(settleSql({ key: "deep_search", moved }));
    expect(text).toMatch(/^with moved as \(update "deep_analyses" set/);
    expect(text).toContain('returning "created_at"),');
  });
});

describe("month totals", () => {
  it("read the month row, and fall back to the day rows before it exists", () => {
    expect(monthStartOf("2026-12-12")).toBe("2026-12-01");
    expect(monthKey("deep_search")).toBe("deep_search:month");
    const { sql: text, params } = render(monthTotalSql("deep_search", "2026-12-12"));
    expect(text).toMatch(/^select coalesce\(\(select q\.count from quota_usage q/);
    expect(params).toEqual(["deep_search:month", "2026-12-01", "deep_search", "2026-12-01", "2027-01-01"]);
  });
});
