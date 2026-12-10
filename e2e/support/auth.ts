import { randomInt, randomUUID } from "node:crypto";

import { test as base, expect, type Page } from "@playwright/test";

/**
 * Tests that create or sign in an account need Neon. Locally the dev server reads .env.local; in CI they run only
 * when the DATABASE_URL secret exists (ci.yml sets HAS_DATABASE) and skip otherwise.
 *
 * In production Better Auth allows 5 sign-ins a minute and 5 sign-ups an hour per client IP, and CI runs `pnpm start`. Each
 * test gets its own X-Forwarded-For address, which `next start` keeps (it only sets the header when absent), so
 * parallel tests never share a bucket. On Vercel the platform overwrites that header with the real IP.
 */

const isCI = !!process.env.CI;
export const hasDatabase = !isCI || process.env.HAS_DATABASE === "true";
export const DATABASE_SKIP_REASON = "Needs the Neon dev branch: the DATABASE_URL secret is absent in this CI run.";

/** Accounts created by the specs use this domain, so they can be found and deleted on the dev branch. */
export const E2E_EMAIL_DOMAIN = "e2e.lqit.test";

export interface Credentials {
  name: string;
  email: string;
  password: string;
}

export const freshCredentials = (): Credentials => ({
  name: "Salma Bennani",
  email: `salma-${randomUUID()}@${E2E_EMAIL_DOMAIN}`,
  password: "atlas-emballage-2026",
});

const randomPrivateIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

/** Creates an account through Better Auth's API; the session cookie lands in the page's browser context. */
export const signUpThroughApi = async (page: Page, credentials: Credentials, baseURL: string) => {
  const response = await page.request.post("/api/auth/sign-up/email", {
    data: credentials,
    // Better Auth checks the Origin of cookie-setting POSTs against its baseURL.
    headers: { origin: new URL(baseURL).origin },
  });
  expect(response.ok(), await response.text()).toBe(true);
};

interface AuthFixtures {
  /** A fresh account, signed in: the page's context holds its session cookie. */
  signedIn: Credentials;
}

export const test = base.extend<AuthFixtures>({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, provide) => {
    await provide({ ...extraHTTPHeaders, "x-forwarded-for": randomPrivateIp() });
  },
  signedIn: async ({ page, baseURL }, provide) => {
    test.skip(!hasDatabase, DATABASE_SKIP_REASON);
    const credentials = freshCredentials();
    await signUpThroughApi(page, credentials, baseURL ?? "http://localhost:3000");
    await provide(credentials);
  },
});

export { expect };

/** Errors from the console and uncaught exceptions during a test. */
export const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
};

/** Opens the sidebar's account menu («Menu du compte»), not /systeme's samples of it. */
export const accountMenuButton = (page: Page) =>
  page.locator("[data-slot=sidebar]").first().getByRole("button", { name: "Menu du compte" });

export const openAccountMenu = async (page: Page) => {
  await accountMenuButton(page).click();
  await expect(page.getByRole("menu")).toBeVisible();
};

const trpcBody = (json: unknown, meta?: { values: Record<string, string[]> }) =>
  JSON.stringify([{ result: { data: meta ? { json, meta } : { json } } }]);

// answers icps.suggest as started without reaching Trigger.dev, so specs never spend the free model quota; returns the call count
export const stubSuggest = async (page: Page) => {
  const calls = { count: 0 };
  await page.route(/\/api\/trpc\/icps\.suggest\?/, (route) => {
    calls.count += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: trpcBody({ ok: true }) });
  });
  return calls;
};

export interface StubSuggestion {
  id: string;
  name: string;
}

// client refetches of icps.getSuggestions read `state.items`; the server-rendered first state stays real
export const stubSuggestions = async (page: Page, state: { items: StubSuggestion[] }) => {
  await page.route(/\/api\/trpc\/icps\.getSuggestions\?/, (route) => {
    const now = new Date().toISOString();
    const items = state.items.map(({ id, name }) => ({
      id,
      name,
      sectors: ["ice_cream"],
      cities: ["fes"],
      radiusKm: 15,
      targetSize: "independent",
      wantedSignals: ["website_missing", "website_broken", "website_slow", "website_no_https", "social_only"],
      aiSignals: true,
      excludes: null,
      status: "suggested",
      origin: "ai",
      rationale: "Comptoirs pour glaciers qui ouvrent.",
      createdAt: now,
      updatedAt: now,
    }));
    const dates = Object.fromEntries(
      items.flatMap((_, index) => [
        [`items.${index}.createdAt`, ["Date"]],
        [`items.${index}.updatedAt`, ["Date"]],
      ]),
    );
    const json = { status: "idle", hasProfile: true, items, remainingToday: 2, runningSince: null };
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: trpcBody(json, items.length > 0 ? { values: dates } : undefined),
    });
  });
  await page.route(/\/api\/trpc\/icps\.dismissSuggestion\?/, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: trpcBody({ id: "stub" }) }),
  );
};
