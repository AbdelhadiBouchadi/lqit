import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { leadFiltersSchema } from "../schemas";
import { leadsOrderBy, leadsWhere, likePattern, toNeighbors } from "./filters";

const dialect = new PgDialect();
const where = (input: Parameters<typeof leadFiltersSchema.parse>[0]) => dialect.sqlToQuery(leadsWhere("u1", leadFiltersSchema.parse(input)));

describe("leadsWhere", () => {
  it("scopes every query to the user", () => {
    const query = where({});
    expect(query.sql).toContain('"leads"."user_id" = $1');
    expect(query.params).toEqual(["u1"]);
  });

  it("asks for every listed signal, not any of them", () => {
    const query = where({ signals: ["website_slow", "website_no_https", "website_slow"] });
    expect(query.sql).toContain('count(distinct ls.kind) from lead_signals ls where ls.lead_id = "leads"."id"');
    expect(query.sql).toMatch(/\) = \$\d+\)$/);
    expect(query.params.at(-1)).toBe(2);
    expect(query.params).toContain("website_slow");
    expect(query.params).toContain("website_no_https");
  });

  it("adds the score, status, profile and search filters", () => {
    const query = where({ minScore: 50, statuses: ["new", "qualified"], icpId: "icp1", searchId: "s1" });
    expect(query.sql).toContain('"leads"."score" >= ');
    expect(query.sql).toContain('"leads"."status" in (');
    expect(query.params).toEqual(expect.arrayContaining(["u1", 50, "new", "qualified", "icp1", "s1"]));
  });

  it("searches the name and the domain with typed wildcards escaped", () => {
    const query = where({ search: "100%_bio" });
    expect(query.sql).toContain('"leads"."company_name" ilike');
    expect(query.sql).toContain('"leads"."domain" ilike');
    expect(query.params).toContain("%100\\%\\_bio%");
  });
});

describe("likePattern", () => {
  it("escapes backslashes too", () => {
    expect(likePattern("a\\b")).toBe("%a\\\\b%");
  });
});

describe("leadsOrderBy", () => {
  it.each([
    ["score", '"leads"."score" desc'],
    ["fit", '"leads"."fit_score" desc'],
    ["need", '"leads"."need_score" desc'],
    ["recent", '"leads"."created_at" desc'],
  ] as const)("%s sorts by its column, then newest, then id", (sort, first) => {
    const parts = leadsOrderBy(sort).map((part) => dialect.sqlToQuery(part).sql);
    expect(parts[0]).toBe(first);
    expect(parts.at(-1)).toBe('"leads"."id" desc');
  });
});

describe("toNeighbors", () => {
  it("reads postgres strings as numbers", () => {
    expect(toNeighbors({ total: "26", position: "1", prev_id: null, next_id: "b" })).toEqual({ total: 26, position: 1, prevId: null, nextId: "b" });
  });

  it("gives no position to a lead outside the filter", () => {
    expect(toNeighbors({ total: "26", position: null, prev_id: null, next_id: null })).toEqual({ total: 26, position: null, prevId: null, nextId: null });
  });

  it("handles the last lead and an empty answer", () => {
    expect(toNeighbors({ total: 3, position: 3, prev_id: "b", next_id: null })).toMatchObject({ prevId: "b", nextId: null });
    expect(toNeighbors(undefined)).toEqual({ total: 0, position: null, prevId: null, nextId: null });
  });
});
