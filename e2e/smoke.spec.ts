import type { Page } from "@playwright/test";

import { collectErrors, expect, test } from "./support/auth";

// every shell page needs a session, so these tests sign up a fresh account first (`signedIn` skips without the
// Neon secret)

// CI runs `pnpm start`, where /systeme is a 404
const isCI = !!process.env.CI;
const SCREENSHOTS = "test-results/screens";

const collectTrpcRequests = (page: Page) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/trpc")) requests.push(request.url());
  });
  return requests;
};

test.describe("smoke", () => {
  test("an anonymous visit to a protected route lands on /connexion, in French", async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto("/recherches");
    await expect(page).toHaveURL(/\/connexion$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page).toHaveTitle("Connexion · Lqit");

    // The home redirect goes through the same door.
    await page.goto("/");
    await expect(page).toHaveURL(/\/connexion$/);
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });

  test("/ redirects to /recherches, rendered in French inside the shell", async ({ page, signedIn }) => {
    const errors = collectErrors(page);

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page).toHaveURL(/\/recherches$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page).toHaveTitle("Recherches · Lqit");

    await expect(page.getByRole("heading", { level: 1, name: "Recherches" })).toBeVisible();
    await expect(page.getByText("Aucune recherche pour l’instant")).toBeVisible();

    const nav = page.locator("[data-slot=sidebar]").first();
    await expect(nav.getByRole("link", { name: "Nouvelle recherche" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Recherches" })).toHaveAttribute("aria-current", "page");
    for (const label of ["Leads", "Profils cibles", "Mon entreprise"]) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await expect(page.getByRole("navigation", { name: "Fil d’Ariane" })).toContainText("Recherches");
    await expect(nav.getByRole("button", { name: "Menu du compte" })).toContainText(signedIn.email);

    await page.screenshot({ path: `${SCREENSHOTS}/recherches-desktop.png`, fullPage: true });
    expect(errors).toEqual([]);
  });

  test("Ctrl+B collapses the sidebar to its rail and back", async ({ page, signedIn }) => {
    void signedIn;
    await page.goto("/recherches");
    await page.waitForLoadState("networkidle");

    const sidebar = page.locator("[data-slot=sidebar][data-state]");
    await expect(sidebar).toHaveAttribute("data-state", "expanded");

    await page.keyboard.press("Control+b");
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");

    await page.keyboard.press("Control+b");
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
  });

  test("at 390px the sidebar opens as a sheet", async ({ page, signedIn }) => {
    void signedIn;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/recherches");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("[data-slot=sidebar][data-mobile=true]")).toHaveCount(0);
    await page.screenshot({ path: `${SCREENSHOTS}/recherches-390.png`, fullPage: true });

    await page.getByRole("button", { name: "Afficher ou masquer le menu" }).click();
    const sheet = page.getByRole("dialog", { name: "Menu" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Leads" })).toBeVisible();
    // Focus moves into the sheet once it opens; Escape before that point is not the sheet's to handle.
    await expect.poll(() => sheet.evaluate((node) => node.contains(document.activeElement))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });

  test("/systeme hydrates health.check without a client fetch (dev only)", async ({ page, signedIn }) => {
    void signedIn;
    if (isCI) {
      // the production build hides the page, even signed in
      const response = await page.goto("/systeme");
      expect(response?.status()).toBe(404);
      return;
    }

    const errors = collectErrors(page);
    const trpcRequests = collectTrpcRequests(page);

    await page.goto("/systeme");
    await page.waitForLoadState("networkidle");

    await expect(page).toHaveTitle("Système de design · Lqit");
    await expect(page.getByTestId("server-time")).toHaveText(/^Heure du serveur : \d{1,2} .+\d{2}:\d{2}$/);
    expect(trpcRequests).toEqual([]);
    expect(errors).toEqual([]);

    await page.screenshot({ path: `${SCREENSHOTS}/systeme-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${SCREENSHOTS}/systeme-390.png`, fullPage: true });
  });
});
