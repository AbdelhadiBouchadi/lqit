import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/database", () => ({ db: {} }));

const { claimQuotaSql, monthStartOf, monthTotalSql, releaseQuotaSql } = await import("./quota");

const dialect = new PgDialect();
const render = (query: Parameters<PgDialect["sqlToQuery"]>[0]) => {
  const { sql, params } = dialect.sqlToQuery(query);
  return { sql: sql.replace(/\s+/g, " "), params };
};

describe("claimQuotaSql", () => {
  it("claims in one statement: insert today's row or add to it, both guarded by the caps", () => {
    const { sql, params } = render(claimQuotaSql({ key: "deep_search", day: "2026-12-12", dailyCap: 5, monthlyCap: 20 }));
    expect(sql).toContain("insert into quota_usage (day, key, count) select");
    expect(sql).toContain("on conflict (day, key) do update set count = quota_usage.count +");
    expect(sql).toContain("returning count");
    // the insert and the update both check the day and the month
    expect(sql.match(/<=/g)).toHaveLength(4);
    expect(params).toEqual(expect.arrayContaining(["deep_search", "2026-12-12", "2026-12-01", 5, 20, 1]));
  });

  it("counts the month as the earlier days plus today's row", () => {
    const { sql } = render(claimQuotaSql({ key: "browser_seconds", day: "2026-12-12", amount: 300, monthlyCap: 3000 }));
    expect(sql).toContain("q.day >= $");
    expect(sql).toContain("q.day < $");
    expect(sql).toContain("+ quota_usage.count +");
  });

  it("leaves out a cap that isn't given", () => {
    const { sql, params } = render(claimQuotaSql({ key: "browser_seconds", day: "2026-12-12", amount: 300, monthlyCap: 3000 }));
    expect(sql.match(/<=/g)).toHaveLength(2);
    expect(params).toContain(3000);
  });
});

describe("releaseQuotaSql", () => {
  it("gives units back without going below zero", () => {
    const { sql, params } = render(releaseQuotaSql({ key: "deep_search", day: "2026-12-12", amount: 2 }));
    expect(sql).toContain("greatest(0, count -");
    expect(params).toEqual([2, "2026-12-12", "deep_search"]);
  });
});

describe("month totals", () => {
  it("start on the first of the month", () => {
    expect(monthStartOf("2026-12-12")).toBe("2026-12-01");
    expect(render(monthTotalSql("deep_search", "2026-12-12")).params).toEqual(["deep_search", "2026-12-01", "2026-12-12"]);
  });
});
