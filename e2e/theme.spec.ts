import type { Page } from "@playwright/test";

import { expect, openAccountMenu, test } from "./support/auth";

/**
 * fix/01-theme: next-themes sets `.dark` on <html> before first paint (no flash), the Clair / Sombre / Système switch
 * persists in localStorage, toasts follow it, and no load logs an error or a hydration warning.
 * 02-auth: the switch lives in the account menu, so its tests sign in first (`signedIn`, skipped without the Neon
 * secret). The no-flash tests use /connexion, which renders without an account.
 */

// Config files are the one place outside src/env.ts that read process.env: CI runs `pnpm start`, where /systeme is a 404.
const isCI = !!process.env.CI;
const SCREENSHOTS = "test-results/screens";

declare global {
  interface Window {
    __htmlClassAtDomContentLoaded?: string;
  }
}

/** Errors, and warnings that mention hydration, from the console and uncaught exceptions. */
const collectProblems = (page: Page) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (message.type() === "error" || (message.type() === "warning" && /hydrat/i.test(text))) problems.push(text);
  });
  page.on("pageerror", (error) => problems.push(error.message));
  return problems;
};

/**
 * Records <html>'s class when DOMContentLoaded fires: the parser is done, the JS bundles haven't hydrated yet. A class
 * present here was set by next-themes' blocking script, i.e. before the first paint.
 */
const recordClassAtDomContentLoaded = (page: Page) =>
  page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      window.__htmlClassAtDomContentLoaded = document.documentElement.className;
    });
  });

const classAtDomContentLoaded = (page: Page) => page.evaluate(() => window.__htmlClassAtDomContentLoaded ?? "");

const storedTheme = (page: Page) => page.evaluate(() => window.localStorage.getItem("theme"));

/** Opens the account menu and picks an item of its «Thème» group. */
const chooseTheme = async (page: Page, label: "Clair" | "Sombre" | "Système") => {
  await openAccountMenu(page);
  const item = page.getByRole("menuitemradio", { name: label });
  await item.click();
  await expect(item).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
};

test.describe("theme", () => {
  test("OS dark: <html> is dark before hydration, no flash", async ({ page }) => {
    const problems = collectProblems(page);
    await recordClassAtDomContentLoaded(page);
    await page.emulateMedia({ colorScheme: "dark" });

    await page.goto("/recherches", { waitUntil: "domcontentloaded" });
    expect((await classAtDomContentLoaded(page)).split(" ")).toContain("dark");

    await page.waitForLoadState("networkidle");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    await page.screenshot({ path: `${SCREENSHOTS}/recherches-dark.png`, fullPage: true });
    expect(problems).toEqual([]);
  });

  test("OS light: no dark class at any point", async ({ page }) => {
    const problems = collectProblems(page);
    await recordClassAtDomContentLoaded(page);
    await page.emulateMedia({ colorScheme: "light" });

    await page.goto("/recherches", { waitUntil: "domcontentloaded" });
    expect((await classAtDomContentLoaded(page)).split(" ")).not.toContain("dark");

    await page.waitForLoadState("networkidle");
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await page.screenshot({ path: `${SCREENSHOTS}/recherches-light.png`, fullPage: true });
    expect(problems).toEqual([]);
  });

  test("the switch: Sombre persists over a light OS, Système follows the OS again", async ({ page, signedIn }) => {
    void signedIn;
    const problems = collectProblems(page);
    await recordClassAtDomContentLoaded(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/recherches");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${SCREENSHOTS}/recherches-light.png`, fullPage: true });

    // Nothing is checked before the user picks: the default is the system, not a stored choice.
    await openAccountMenu(page);
    await expect(page.getByRole("menuitemradio", { name: "Système" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");

    await chooseTheme(page, "Sombre");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    expect(await storedTheme(page)).toBe("dark");

    // A stored choice beats the OS, and is applied before hydration.
    await page.reload({ waitUntil: "domcontentloaded" });
    expect((await classAtDomContentLoaded(page)).split(" ")).toContain("dark");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await page.screenshot({ path: `${SCREENSHOTS}/recherches-dark.png`, fullPage: true });

    await chooseTheme(page, "Système");
    expect(await storedTheme(page)).toBe("system");
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    // Système keeps following the OS live.
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    expect(problems).toEqual([]);
  });

  test("toasts follow the chosen theme (dev only)", async ({ page, signedIn }) => {
    void signedIn;
    test.skip(isCI, "The toast sampler is on /systeme, a 404 in the production build.");

    const problems = collectProblems(page);
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/systeme");
    await page.waitForLoadState("networkidle");

    // Sombre over a light OS: a dark toaster proves Sonner reads next-themes, not the media query.
    await chooseTheme(page, "Sombre");
    await page.getByRole("button", { name: "Afficher les quatre toasts" }).first().click();
    const toaster = page.locator("[data-sonner-toaster]");
    await expect(toaster).toHaveAttribute("data-sonner-theme", "dark");

    await chooseTheme(page, "Clair");
    await expect(toaster).toHaveAttribute("data-sonner-theme", "light");

    expect(problems).toEqual([]);
  });
});
