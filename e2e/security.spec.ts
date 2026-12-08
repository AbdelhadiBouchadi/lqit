import { collectErrors, expect, test } from "./support/auth";

const STATIC_HEADERS = [
  "x-content-type-options",
  "referrer-policy",
  "x-frame-options",
  "permissions-policy",
  "strict-transport-security",
];

const nonceOf = (csp: string) => /'nonce-([^']+)'/.exec(csp)?.[1];

test.describe("security headers", () => {
  test("/connexion sends the static headers, no X-Powered-By, and a nonce CSP its scripts carry", async ({
    request,
  }) => {
    const response = await request.get("/connexion");
    expect(response.status()).toBe(200);

    const headers = response.headers();
    for (const name of STATIC_HEADERS) expect(headers[name], name).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();

    const csp = headers["content-security-policy"] ?? "";
    const nonce = nonceOf(csp);
    expect(nonce).toBeTruthy();
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);

    const html = await response.text();
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    for (const tag of scripts) expect(tag).toContain(`nonce="${nonce}"`);
  });

  test("every page view gets a fresh nonce", async ({ request }) => {
    const first = nonceOf((await request.get("/connexion")).headers()["content-security-policy"] ?? "");
    const second = nonceOf((await request.get("/connexion")).headers()["content-security-policy"] ?? "");
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);
  });

  test("the redirect off a protected page carries the CSP too", async ({ request }) => {
    const response = await request.get("/recherches", { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers()["content-security-policy"]).toContain("'nonce-");
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`no CSP violation or console error on the auth pages (${colorScheme})`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.emulateMedia({ colorScheme });

      for (const path of ["/connexion", "/inscription"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
      }
      // the theme script ran under the CSP: it is what puts the class on <html>
      await expect(page.locator("html")).toHaveClass(colorScheme === "dark" ? /\bdark\b/ : /\blight\b/);
      expect(errors).toEqual([]);
    });

    test(`no CSP violation or console error on /recherches, signed in (${colorScheme})`, async ({
      page,
      signedIn,
    }) => {
      void signedIn;
      const errors = collectErrors(page);
      await page.emulateMedia({ colorScheme });

      await page.goto("/recherches");
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("heading", { level: 1, name: "Recherches" })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(colorScheme === "dark" ? /\bdark\b/ : /\blight\b/);
      expect(errors).toEqual([]);
    });
  }
});
