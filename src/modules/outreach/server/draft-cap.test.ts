import { type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ DAILY_DRAFT_CAP_PER_USER: 10 }));
const db = vi.hoisted(() => ({ insert: vi.fn(), update: vi.fn(), execute: vi.fn() }));

vi.mock("@/env", () => ({ env }));
vi.mock("@/database", () => ({ db }));

const { claimDraftAttempt, failDraft, releaseDraftAttempt } = await import("./draft-cap");

const dialect = new PgDialect();
const render = (query: SQL) => dialect.sqlToQuery(query);

// records what each update set, and answers like a matched row
const chain = (sets: unknown[]) => {
  const self: Record<string, unknown> = {};
  for (const name of ["values", "onConflictDoNothing", "where"]) self[name] = () => self;
  self.set = (values: unknown) => (sets.push(values), self);
  self.returning = async () => [{ id: "p1" }];
  self.then = (resolve: (value: unknown) => void) => resolve(undefined);
  return self;
};

beforeEach(() => {
  env.DAILY_DRAFT_CAP_PER_USER = 10;
  vi.clearAllMocks();
});

describe("claimDraftAttempt", () => {
  it("refuses every draft when the cap is 0, without touching the database", async () => {
    env.DAILY_DRAFT_CAP_PER_USER = 0;
    await expect(claimDraftAttempt("u1", new Date())).resolves.toBe(false);
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
  });

  it("leaves the profile's updated_at where it was", async () => {
    const sets: Record<string, SQL>[] = [];
    db.insert.mockImplementation(() => chain([]));
    db.update.mockImplementation(() => chain(sets));
    await expect(claimDraftAttempt("u1", new Date())).resolves.toBe(true);
    await releaseDraftAttempt("u1", new Date());
    for (const set of sets) expect(render(set.updatedAt!).sql).toBe('"business_profiles"."updated_at"');
  });
});

describe("failDraft", () => {
  it("fails only the claimed generation still drafting, and refunds the day it was claimed", async () => {
    db.execute.mockResolvedValue({ rows: [] });
    // settled the next day: the refund still goes to the day the attempt was spent on
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-11T12:00:00.000Z") });
    const claimedAt = new Date("2026-12-10T12:00:00.000Z");
    await failDraft("u1", "d1", claimedAt);
    vi.useRealTimers();
    const { sql, params } = render(db.execute.mock.calls[0]![0] as SQL);
    expect(sql).toContain(`"outreach_drafts"."status" = 'drafting'`);
    expect(sql).toContain(`date_trunc('milliseconds', "outreach_drafts"."updated_at") = $`);
    expect(params).toEqual(["d1", "u1", claimedAt.toISOString(), "u1", "2026-12-10"]);
  });

  it("reports a refund only when a row was failed", async () => {
    db.execute.mockResolvedValueOnce({ rows: [{ id: "p1" }] }).mockResolvedValueOnce({ rows: [] });
    await expect(failDraft("u1", "d1", new Date())).resolves.toBe(true);
    await expect(failDraft("u1", "d1", new Date())).resolves.toBe(false);
  });
});
