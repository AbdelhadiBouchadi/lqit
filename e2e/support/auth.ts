import { randomInt, randomUUID } from "node:crypto";

import { test as base, expect, type Page } from "@playwright/test";

/**
 * Auth helpers for the E2E specs (02-auth).
 *
 * Database: tests that create or sign in an account need Neon. Locally the dev server reads .env.local, so they run;
 * in CI they run only when the DATABASE_URL secret exists (ci.yml sets HAS_DATABASE) and skip cleanly otherwise.
 * Config and test files are the one place outside src/env.ts that read process.env.
 *
 * Rate limiting: Better Auth allows 3 sign-in or sign-up calls per 10 s per client IP in production (CI runs
 * `pnpm start`). Each test gets its own X-Forwarded-For address, which `next start` keeps (it only sets the header when
 * absent), so parallel tests never share a bucket. On Vercel the platform overwrites that header with the real IP.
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
