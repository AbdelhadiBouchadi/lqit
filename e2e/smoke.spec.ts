import { expect, test } from "@playwright/test";

/** Grows with each branch (docs/07-testing.md §3). 02-auth adds: anonymous visit to a protected route lands on /connexion. */
test.describe("smoke", () => {
  test("home renders in French, hydrates health without a client fetch, logs no error", async ({ page }) => {
    const trpcRequests: string[] = [];
    const consoleErrors: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/trpc")) trpcRequests.push(request.url());
    });
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // 1. French document and title (the app name; deeper pages get "%s · Lqit").
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page).toHaveTitle("Lqit");

    // 2. The useSuspenseQuery view shows health.check's Date, formatted in French…
    await expect(page.getByTestId("server-time")).toHaveText(/^Heure du serveur : \d{1,2} .+\d{2}:\d{2}$/);
    // …from the server prefetch: no /api/trpc request on first paint.
    expect(trpcRequests).toEqual([]);

    // 3. No console error during load.
    expect(consoleErrors).toEqual([]);
  });

  test("the server-rendered HTML already contains the health result", async ({ request }) => {
    const response = await request.get("/");
    expect(response.ok()).toBe(true);
    expect(await response.text()).toContain("Heure du serveur");
  });
});
