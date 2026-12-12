import { getTableName, type Table } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

import { initialProgress } from "@/modules/lead-searches/lib/progress";
import type { IcpSnapshot, SearchProgress } from "@/modules/lead-searches/schemas";

import { generateStructured } from "./generate";
import type { FetchPageResult } from "./lib/fetch-page";
import type { CandidatePlace, LeadSource } from "./sources/types";
import { answering, failing } from "./testing/mock-models";

vi.mock("@/database", () => ({ db: {} }));

const { runLeadSearch } = await import("./run-lead-search");
type RunDeps = Parameters<typeof runLeadSearch>[1];

const CASA = { lat: 33.5731, lon: -7.5898 };
const TEXT = "Café, petit-déjeuner et pâtisseries maison au cœur du Maârif. Ouvert tous les jours de 7 h à 23 h. Réservations au 0612 34 56 78. © 2016";

const ICP: IcpSnapshot = {
  name: "Cafés sans site, Casablanca",
  sectors: ["cafe"],
  cities: ["casablanca"],
  radiusKm: 10,
  targetSize: "independent",
  wantedSignals: ["website_missing", "website_broken", "website_slow", "website_no_https", "social_only"],
  excludes: null,
};

// even places have a site, every third a Facebook page; all inside the radius
const makePlaces = (count: number, source: "overture" | "osm" = "overture", offset = 0): CandidatePlace[] =>
  Array.from({ length: count }, (_, i) => {
    const n = i + offset;
    return {
      source,
      overtureId: source === "overture" ? `o${n}` : null,
      osmType: source === "osm" ? "node" : null,
      osmId: source === "osm" ? 1000 + n : null,
      name: `Café ${source} ${n}`,
      category: "cafe",
      categoryMatch: n % 5 === 4 ? "alternate" : "primary",
      address: n % 4 === 0 ? `${n} rue Atlas` : null,
      locality: "الدار البيضاء",
      lat: CASA.lat + n * 0.01,
      lon: CASA.lon,
      websites: n % 2 === 0 ? [`https://cafe${n}.ma`] : [],
      socials: n % 3 === 0 ? [`https://facebook.com/cafe${n}`, ...(n % 9 === 0 ? [`https://instagram.com/cafe${n}`] : [])] : [],
      phones: n % 2 === 1 ? [`+21252200${String(n).padStart(4, "0")}`] : [],
      emails: [],
      confidence: n % 3 === 1 ? 0.6 : 0.9,
      updatedAt: null,
    };
  });

const source = (key: "overture" | "osm", search: LeadSource["search"]): LeadSource & { search: ReturnType<typeof vi.fn> } => ({
  key,
  search: vi.fn(search),
});

interface FakeState {
  search: Record<string, unknown> | undefined;
  canceled: boolean;
  // the user cancels as this write arrives
  cancelOn?: (values: Record<string, unknown>) => boolean;
  existing: {
    overtureId: string | null;
    osmId: number | null;
    domain: string | null;
    companyName: string;
    neighbourhood: string | null;
    locality: string | null;
    cityKey: string | null;
    score: number;
  }[];
  updates: Record<string, unknown>[];
  leadInserts: Record<string, unknown>[][];
  signalRows: Record<string, unknown>[];
  evidenceRows: Record<string, unknown>[];
  eventRows: Record<string, unknown>[];
}

// just the calls the pipeline makes; WHERE clauses are not evaluated, a canceled row is a flag
const fakeDb = (state: FakeState) => {
  const resolved = <T>(value: T) => ({ then: (ok: (v: T) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(value).then(ok, ko) });
  return {
    query: {
      leadSearches: { findFirst: async () => (state.canceled ? undefined : state.search) },
      // the leads this search saved, as step 7 reads them to pick the best
      leads: {
        findMany: async () =>
          state.leadInserts.flatMap((rows, batch) => rows.map((row, i) => ({ id: `lead-${batch + 1}-${i}`, score: Number(row.score ?? 0), createdAt: new Date("2026-12-10T10:00:00Z") }))),
      },
    },
    select: (fields: Record<string, unknown>) => ({
      from: (table: Table) => {
        const name = getTableName(table);
        const rows = () => {
          if (name === "places") return [{ release: "2026-11-18.0" }];
          if ("total" in fields) return [{ total: state.existing.length + state.leadInserts.flat().length }];
          return state.existing;
        };
        return { limit: () => resolved(rows()), where: () => resolved(rows()) };
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: () => ({
          returning: async () => {
            if (state.cancelOn?.(values)) state.canceled = true;
            if (state.canceled) return [];
            state.updates.push(structuredClone(values));
            return [{ id: "s1" }];
          },
        }),
      }),
    }),
    insert: (table: Table) => ({
      values: (rows: Record<string, unknown>[]) => {
        const name = getTableName(table);
        if (name === "leads") {
          return {
            onConflictDoNothing: () => ({
              returning: async () => {
                state.leadInserts.push(rows);
                return rows.map((row, i) => ({ id: `lead-${state.leadInserts.length}-${i}`, overtureId: row.overtureId, osmId: row.osmId, companyName: row.companyName }));
              },
            }),
          };
        }
        const target = name === "lead_signals" ? state.signalRows : name === "lead_events" ? state.eventRows : state.evidenceRows;
        target.push(...rows);
        return { onConflictDoNothing: () => resolved(undefined), ...resolved(undefined) };
      },
    }),
  };
};

const EXTRACT = {
  companies: Array.from({ length: 10 }, (_, index) => ({
    index,
    companyName: "",
    neighbourhood: "Maârif",
    branchCount: 1,
    sizeCue: "",
    copyrightYear: 2016,
    onlySocialLinks: false,
  })),
};
const SCORE = {
  leads: Array.from({ length: 10 }, (_, index) => ({
    index,
    sector: "match",
    size: "unknown",
    notes: "unknown",
    reason: "Café du Maârif sans site à jour.",
  })),
};

const setup = (
  options: { overture?: LeadSource["search"]; osm?: LeadSource["search"]; targetCount?: number; chains?: RunDeps["chains"]; deepSearch?: boolean } = {},
) => {
  const state: FakeState = {
    search: {
      id: "s1",
      userId: "u1",
      icpId: "icp1",
      icpSnapshot: ICP,
      targetCount: options.targetCount ?? 20,
      providersUsed: [],
      status: "queued",
      progress: initialProgress({ deepSearch: options.deepSearch }),
    },
    canceled: false,
    existing: [],
    updates: [],
    leadInserts: [],
    signalRows: [],
    evidenceRows: [],
    eventRows: [],
  };
  const calls: string[] = [];
  const overture = source("overture", options.overture ?? (async (_query, limit) => makePlaces(30).slice(0, limit)));
  const osm = source("osm", options.osm ?? (async () => []));
  const fetchPage = vi.fn(
    async (url: string): Promise<FetchPageResult> =>
      url.includes("cafe4.") ? { ok: false, reason: "httpError", status: 500 } : { ok: true, url, html: `<p>${TEXT}</p>`, text: TEXT },
  );
  const deps: RunDeps = {
    db: fakeDb(state) as unknown as RunDeps["db"],
    overture,
    osm,
    fetchPage,
    probeLcp: async (url) => (url.includes("cafe2.") ? 6500 : 1500),
    generate: (async (args: Parameters<typeof generateStructured>[0]) => {
      calls.push(args.instructions.slice(0, 20));
      return generateStructured(args);
    }) as RunDeps["generate"],
    chains: options.chains ?? { extract: [answering("google", EXTRACT)], score: [answering("google", SCORE)] },
    minConfidence: 0.77,
    now: () => new Date("2026-12-10T10:00:00Z"),
  };
  const lastUpdate = () => state.updates.at(-1) ?? {};
  return { state, deps, calls, overture, osm, fetchPage, lastUpdate };
};

describe("runLeadSearch", () => {
  it("finds, checks, reads and scores within the AI budget, saving each batch as it goes", async () => {
    const { state, deps, calls, osm, lastUpdate } = setup();
    const outcome = await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);

    expect(outcome).toEqual({ status: "completed", leadsNew: 20, leadsKnown: 0, errorKey: null });
    expect(calls.length).toBeLessThanOrEqual(10);
    expect(state.leadInserts.length).toBeGreaterThan(1);
    expect(state.leadInserts.every((batch) => batch.length <= 10)).toBe(true);
    expect(osm.search).not.toHaveBeenCalled();

    const final = lastUpdate();
    expect(final).toMatchObject({ status: "completed", countsTowardCap: true, leadsNew: 20, sources: ["overture"] });
    expect(state.updates[0]).toMatchObject({ status: "running", aiRequestBudget: 10, placesRelease: "2026-11-18.0" });
    expect((final.progress as SearchProgress).steps.every((step) => step.status === "done")).toBe(true);
  });

  it("turns site checks into signals and points, with the copyright as evidence", async () => {
    const { state, deps } = setup();
    await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    const kinds = new Set(state.signalRows.map((row) => row.kind));
    expect(kinds).toEqual(new Set(["website_missing", "social_only", "website_broken", "website_slow"]));
    expect(state.signalRows.every((row) => typeof row.points === "number" && (row.points as number) > 0)).toBe(true);
    expect(state.evidenceRows[0]).toMatchObject({ highlight: "© 2016" });
    const lead = state.leadInserts.flat()[0]!;
    expect(lead.score).toBe((lead.fitScore as number) + (lead.needScore as number));
    expect(lead.needScore as number).toBeLessThanOrEqual(60);
  });

  it("starts each new lead's history with a found event for this search", async () => {
    const { state, deps } = setup();
    await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    const saved = state.leadInserts.flat().length;
    expect(state.eventRows).toHaveLength(saved);
    expect(state.eventRows.every((row) => row.type === "found" && row.searchId === "s1" && row.userId === "u1")).toBe(true);
  });

  it("computes fit from five criteria, so leads with the same verdicts still score apart", async () => {
    const { state, deps, calls } = setup();
    await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    const saved = state.leadInserts.flat();
    expect(calls.length).toBeLessThanOrEqual(10);
    expect(new Set(saved.map((lead) => lead.score)).size).toBeGreaterThan(4);
    for (const lead of saved) {
      expect(lead.score).toBe((lead.fitScore as number) + (lead.needScore as number));
      const criteria = lead.fitCriteria as { key: string; params: { points: number } }[];
      expect(criteria.map((criterion) => criterion.key)).toEqual(["sector", "zone", "listing", "size", "notes"]);
      expect(criteria.reduce((sum, criterion) => sum + criterion.params.points, 0)).toBe(lead.fitScore);
    }
    // a social page alone is graded, and the Arabic locality stays as Overture gave it
    const fbOnly = state.signalRows.filter((row) => row.kind === "social_only").map((row) => row.points);
    expect(new Set(fbOnly)).toEqual(new Set([10, 15]));
    expect(saved[0]?.locality).toBe("الدار البيضاء");
  });

  it("publishes the raw locality and city key so the page can name the place in French", async () => {
    const published: { found: { locality: string | null; cityKey: string | null }[] }[] = [];
    const { deps } = setup();
    await runLeadSearch({ searchId: "s1", userId: "u1" }, { ...deps, publish: (snapshot) => void published.push(structuredClone(snapshot)) });
    expect(published.at(-1)?.found[0]).toMatchObject({ locality: "الدار البيضاء", cityKey: "casablanca" });
  });

  it("counts a lead the user already has and never saves it again", async () => {
    const { state, deps } = setup();
    state.existing = [{ overtureId: "o1", osmId: null, domain: null, companyName: "Café connu", neighbourhood: null, locality: null, cityKey: "casablanca", score: 70 }];
    const outcome = await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    expect(outcome).toMatchObject({ leadsKnown: 1 });
    expect(state.leadInserts.flat().some((row) => row.overtureId === "o1")).toBe(false);
  });

  it("tops a short Overture answer up with OSM and says so", async () => {
    const { deps, osm, lastUpdate } = setup({
      overture: async () => makePlaces(9),
      osm: async () => makePlaces(8, "osm", 100),
    });
    const outcome = await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    expect(osm.search).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({ status: "completed", leadsNew: 17 });
    const final = lastUpdate();
    expect(final.sources).toEqual(["overture", "osm"]);
    expect((final.progress as SearchProgress).events).toMatchObject([
      { type: "source_topup", reason: "fewPlaces", params: { found: 9, target: 20, added: 8 } },
    ]);
  });

  it("fails without counting when neither places source answers", async () => {
    const { deps, lastUpdate } = setup({
      overture: async () => {
        throw new Error("db down");
      },
      osm: async () => {
        throw new Error("overpass down");
      },
    });
    await expect(runLeadSearch({ searchId: "s1", userId: "u1" }, deps)).resolves.toEqual({ status: "failed", errorKey: "errors.searches.placesUnavailable" });
    expect(lastUpdate()).toMatchObject({ status: "failed", countsTowardCap: false });
  });

  it("an empty zone completes with no lead and gives the search back", async () => {
    const { deps, calls, lastUpdate } = setup({ overture: async () => [] });
    const outcome = await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    expect(outcome).toMatchObject({ status: "completed", leadsNew: 0, errorKey: "errors.searches.noPlaces" });
    expect(calls).toHaveLength(0);
    expect(lastUpdate()).toMatchObject({ countsTowardCap: false });
  });

  it("fails on aiQuota when every free model refuses", async () => {
    const { deps, lastUpdate } = setup({ chains: { extract: [failing("google", 429), failing("groq", 429)], score: [failing("google", 429)] } });
    await expect(runLeadSearch({ searchId: "s1", userId: "u1" }, deps)).resolves.toEqual({ status: "failed", errorKey: "errors.searches.aiQuota" });
    expect(lastUpdate()).toMatchObject({ status: "failed", countsTowardCap: false });
  });

  it("records a fallback to the next free provider", async () => {
    const { deps, lastUpdate } = setup({
      chains: { extract: [failing("google", 429), answering("groq", EXTRACT)], score: [answering("groq", SCORE)] },
    });
    await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    const final = lastUpdate();
    expect(final.providersUsed).toEqual(["groq"]);
    expect((final.progress as SearchProgress).events[0]).toMatchObject({ type: "provider_fallback", from: "google", to: "groq" });
  });

  it("does nothing for a canceled search", async () => {
    const { state, deps, overture } = setup();
    state.canceled = true;
    await expect(runLeadSearch({ searchId: "s1", userId: "u1" }, deps)).resolves.toEqual({ status: "skipped" });
    expect(overture.search).not.toHaveBeenCalled();
  });

  it("hands the two best leads to a deep search when the user asked for one", async () => {
    const { deps, lastUpdate } = setup({ deepSearch: true });
    const start = vi.fn(async (leadIds: string[]) => ({ batchId: leadIds.length ? "b1" : "none" }));
    deps.deepSearch = { remaining: async () => ({ count: 2, blockedBy: null }), start };
    await expect(runLeadSearch({ searchId: "s1", userId: "u1" }, deps)).resolves.toMatchObject({ status: "completed" });
    const leadIds = start.mock.calls[0]?.[0] as string[] | undefined;
    expect(leadIds).toHaveLength(2);
    const step = (lastUpdate().progress as SearchProgress).steps.find((row) => row.key === "deep_search");
    expect(step).toMatchObject({ status: "done", params: { batchId: "b1", count: 2 } });
  });

  it("never starts the deep batch of a search canceled before its last step", async () => {
    const { state, deps } = setup({ deepSearch: true });
    const start = vi.fn(async () => ({ batchId: "b1" }));
    deps.deepSearch = { remaining: async () => ({ count: 2, blockedBy: null }), start };
    state.cancelOn = (values) => (values.progress as SearchProgress | undefined)?.steps.some((row) => row.key === "deep_search" && row.status === "running") ?? false;
    await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    expect(start).not.toHaveBeenCalled();
  });

  it("skips the deep search with the budget that stopped it", async () => {
    const { deps, lastUpdate } = setup({ deepSearch: true });
    const start = vi.fn(async (leadIds: string[]) => ({ batchId: leadIds.length ? "b1" : "none" }));
    deps.deepSearch = { remaining: async () => ({ count: 0, blockedBy: "monthCap" }), start };
    await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    expect(start).not.toHaveBeenCalled();
    const step = (lastUpdate().progress as SearchProgress).steps.find((row) => row.key === "deep_search");
    expect(step).toMatchObject({ status: "skipped", params: { reason: "monthCap" } });
  });

  it("has no step 7 when the search was launched without it", async () => {
    const { deps, lastUpdate } = setup();
    await runLeadSearch({ searchId: "s1", userId: "u1" }, deps);
    expect((lastUpdate().progress as SearchProgress).steps.map((row) => row.key)).not.toContain("deep_search");
  });
});
