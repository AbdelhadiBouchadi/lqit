import { describe, expect, it, vi } from "vitest";

// any database or Trigger.dev call at all is recorded: a refused demo call must make none
const touched: string[] = vi.hoisted(() => []);

const db = vi.hoisted(() => {
  const spy = (name: string): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) => {
        if (prop === "then") return undefined;
        touched.push(`${name}.${String(prop)}`);
        return spy(`${name}.${String(prop)}`);
      },
      apply: () => {
        touched.push(`${name}()`);
        return spy(`${name}()`);
      },
    });
  return spy("db");
});

vi.mock("@/database", () => ({ db }));
vi.mock("@/env", () => ({
  env: {
    DEMO_ACCOUNT_EMAIL: "demo@lqit.app",
    DAILY_RUN_CAP_PER_USER: 3,
    DAILY_RUN_CAP_GLOBAL: 30,
    DAILY_DRAFT_CAP_PER_USER: 10,
    PLACES_MIN_CONFIDENCE: 0.5,
    DEEP_DAILY_CAP_PER_USER: 2,
    DEEP_DAILY_CAP_GLOBAL: 5,
    DEEP_MONTHLY_CAP: 20,
    BROWSER_SECONDS_MONTHLY_CAP: 3000,
    DEEP_SESSION_SECONDS: 300,
  },
}));
vi.mock("@/lib/auth", () => ({ getSession: async () => null }));
vi.mock("@/lib/browserbase", () => ({ liveViewUrl: vi.fn(), releaseSession: vi.fn() }));
vi.mock("@trigger.dev/sdk", () => {
  const record = (name: string) => vi.fn(() => touched.push(name));
  return {
    auth: { createPublicToken: record("auth.createPublicToken") },
    runs: { cancel: record("runs.cancel"), retrieve: record("runs.retrieve") },
    tasks: { trigger: record("tasks.trigger") },
  };
});

const { createCallerFactory } = await import("@/trpc/init");
const { appRouter } = await import("./_app");

const demo = createCallerFactory(appRouter)({ session: { user: { id: "demo-user", email: "demo@lqit.app" } } } as never);
const refused = { code: "FORBIDDEN", message: "errors.demo.readOnlyAction" };

// every procedure that spends a free request (models, PageSpeed, Overpass, Browserbase)
const blocked: [string, () => Promise<unknown>][] = [
  ["leadSearches.create", () => demo.leadSearches.create({ icpId: "demo-icp-restaurants", targetCount: 20, deepSearchBest: false })],
  ["businessProfile.draftFromUrl", () => demo.businessProfile.draftFromUrl({ websiteUrl: "https://studio-nakhla.example" })],
  ["icps.suggest", () => demo.icps.suggest()],
  ["outreach.draft", () => demo.outreach.draft({ leadId: "demo-lead-01", channel: "email", language: "fr" })],
  ["deepSearch.start", () => demo.deepSearch.start({ leadIds: ["demo-lead-01"] })],
  ["deepSearch.startBest", () => demo.deepSearch.startBest({ searchId: "demo-search-best" })],
];

describe("the demo account", () => {
  it.each(blocked)("is refused %s before anything is read, claimed or triggered", async (_name, call) => {
    touched.length = 0;
    await expect(call()).rejects.toMatchObject(refused);
    expect(touched).toEqual([]);
  });
});
