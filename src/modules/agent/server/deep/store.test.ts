import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it, vi } from "vitest";

import { leadEvidence, leadSignals } from "@/database/schema";

import type { AnalysisLead, EvidenceToSave } from "./store";

// a query builder that records what each insert writes and answers every await with no rows
const fake = vi.hoisted(() => {
  const writes: { table: unknown; values: unknown }[] = [];
  const updates: unknown[] = [];
  const builder = (onValues: (values: unknown) => void): unknown =>
    new Proxy(
      {},
      {
        get: (_target, prop) => {
          if (prop === "then") return (resolve: (rows: unknown[]) => void) => resolve([]);
          if (prop === "values" || prop === "set")
            return (values: unknown) => {
              onValues(values);
              return builder(() => undefined);
            };
          return () => builder(() => undefined);
        },
      },
    );
  const db = {
    insert: (table: unknown) => builder((values) => writes.push({ table, values })),
    update: () => builder((values) => updates.push(values)),
    batch: async () => [],
  };
  return { writes, updates, db };
});

vi.mock("@/database", () => ({ db: fake.db }));

const { createDeepStore, saveResultBatch } = await import("./store");
const { scoreFindings } = await import("./findings");

const lead: AnalysisLead = {
  id: "l1",
  companyName: "Brasserie Lamia",
  category: "restaurant",
  website: "https://brasserie-lamia.ma/",
  domain: "brasserie-lamia.ma",
  socialLinks: [],
  phones: [],
  cityKey: "casablanca",
  fitScore: 36,
  needScore: 0,
  score: 36,
  wantedSignals: ["website_broken", "website_no_https"],
  signals: [],
};

const evidenceOf = (key: EvidenceToSave["key"], url: string): EvidenceToSave => ({ key, url, excerpt: "Not Found", highlight: null, screenshot: null });

describe("saveResult", () => {
  it("drops a finding our code didn't verify before anything reaches the lead, and says so", async () => {
    fake.writes.length = 0;
    const warn = vi.fn();
    const findingKeys = ["no_https", "link_broken"] as const;
    const result = await createDeepStore({ warn }).saveResult({
      userId: "u1",
      analysisId: "a1",
      lead,
      scored: scoreFindings([], findingKeys.map((key) => ({ key })), lead.wantedSignals),
      findingKeys,
      evidence: [evidenceOf("no_https", "http://brasserie-lamia.ma/"), evidenceOf("link_broken", "https://brasserie-lamia.ma/menu")],
    });
    const signals = fake.writes.find((write) => write.table === leadSignals)?.values as { kind: string }[];
    const evidence = fake.writes.find((write) => write.table === leadEvidence)?.values as { findingKey: string }[];
    expect(signals.map((signal) => signal.kind)).toEqual(["website_broken"]);
    expect(evidence.map((item) => item.findingKey)).toEqual(["link_broken"]);
    expect(warn).toHaveBeenCalledExactlyOnceWith("unverified deep finding dropped", { analysisId: "a1", key: "no_https" });
    // scored again without the dropped key: the HTTPS points never count
    expect(result.scoreAfter).toBe(lead.fitScore + scoreFindings([], [{ key: "link_broken" }], lead.wantedSignals).needAfter);
  });

  it("writes nothing when every finding is dropped", async () => {
    fake.writes.length = 0;
    fake.updates.length = 0;
    const result = await createDeepStore().saveResult({
      userId: "u1",
      analysisId: "a1",
      lead,
      scored: scoreFindings([], [{ key: "no_https" }], lead.wantedSignals),
      findingKeys: ["no_https"],
      evidence: [evidenceOf("no_https", "http://brasserie-lamia.ma/")],
    });
    expect(fake.writes).toHaveLength(0);
    expect(fake.updates).toHaveLength(0);
    expect(result.scoreAfter).toBe(lead.score);
  });
});

describe("saveResultBatch", () => {
  const statements = (withSignals: AnalysisLead["signals"]) => {
    const withLead = { ...lead, signals: withSignals };
    const findingKeys = ["link_broken"] as const;
    const batch = saveResultBatch(drizzle.mock(), {
      userId: "u1",
      analysisId: "a1",
      lead: withLead,
      scored: scoreFindings(withLead.signals, findingKeys.map((key) => ({ key })), withLead.wantedSignals),
      evidence: [evidenceOf("link_broken", "https://brasserie-lamia.ma/menu")],
      now: new Date("2026-12-12T10:00:00Z"),
    });
    return batch.map((query) => (query as unknown as { toSQL: () => { sql: string } }).toSQL().sql);
  };

  it("writes the new signal, the changed points, the evidence and the score, in that order", () => {
    const sqls = statements([{ id: "sig1", kind: "website_no_https", params: {}, points: 15 }]);
    expect(sqls[0]).toMatch(/^insert into "lead_signals"/);
    expect(sqls.at(-2)).toMatch(/^insert into "lead_evidence"/);
    expect(sqls.at(-1)).toMatch(/^update "leads"/);
    for (const middle of sqls.slice(1, -2)) expect(middle).toMatch(/^update "lead_signals"/);
  });

  it("points the evidence of a new kind at its signal through a subquery, never a literal id", () => {
    const [, evidence] = statements([]);
    expect(evidence).toContain("(select id from lead_signals where lead_id = $");
    expect(evidence).toContain("order by (source_kind = 'deep_search') desc limit 1)");
  });
});
