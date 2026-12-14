import type { Page } from "@playwright/test";

import { collectErrors, DATABASE_SKIP_REASON, expect, hasDatabase, test } from "./support/auth";

// the button only renders when the public demo e-mail and password were set for this server, and the demo is seeded
const hasDemo = !!process.env.NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL && !!process.env.NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD;
const DEMO_SKIP_REASON = "Needs NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL, NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD and DEMO_ACCOUNT_EMAIL, and `pnpm db:seed:demo`.";

const SCREENSHOTS = "test-results/screens";
const AFTER_SERVER = { timeout: 15_000 };
const LOCKED = "Désactivé sur le compte démo. Créez un compte gratuit pour vous en servir.";
// a seeded lead with no draft and no analysis
const PLAIN_LEAD = "/leads/demo-lead-beaute-16";
const REPLAY = "/recherches/demo-search-best/analyse?lot=demo-deep-batch-replay";

const exploreDemo = async (page: Page) => {
  await page.goto("/connexion");
  await page.getByRole("button", { name: "Explorer la démo, sans compte" }).click();
  await page.waitForURL("**/recherches", AFTER_SERVER);
};

test.describe("demo account", () => {
  test.skip(!hasDatabase, DATABASE_SKIP_REASON);
  test.skip(!hasDemo, DEMO_SKIP_REASON);
  // each test walks several pages, and the dev server compiles each one on first visit
  test.setTimeout(90_000);

  test("«Explorer la démo» lands on the searches with the banner and the «Démo» quota", async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1296, height: 900 });
    await exploreDemo(page);
    await expect(page.getByRole("note").getByText("Compte de démonstration.")).toBeVisible();
    await expect(page.getByText("Démo", { exact: true })).toHaveCount(2);
    await expect(page.getByText("Compte démo").first()).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/demo-banner.png` });
    expect(errors).toEqual([]);
  });

  test("launches are disabled with the explanation, a status change still works", async ({ page }) => {
    await page.setViewportSize({ width: 1296, height: 900 });
    await exploreDemo(page);

    await page.goto("/recherches/nouvelle");
    await expect(page.getByText("Désactivé sur le compte démo.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Lancer la recherche" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Créer un compte gratuit" })).toHaveCount(2);
    await page.screenshot({ path: `${SCREENSHOTS}/demo-new-search.png`, fullPage: true });

    await page.goto(PLAIN_LEAD);
    await expect(page.getByRole("button", { name: "Lancer l’analyse" })).toBeDisabled();
    await expect(page.getByText(LOCKED).first()).toBeAttached();
    await expect(page.getByText("Exemple fictif")).toBeVisible();
    await expect(page.getByText("Données de démonstration").first()).toBeVisible();

    // the account is shared: the status goes back to where it was
    const statusButton = page.getByRole("button", { name: /^Changer le statut de/ }).first();
    const before = /actuellement (.+)$/.exec((await statusButton.getAttribute("aria-label")) ?? "")?.[1] ?? "Nouveau";
    const next = before === "Qualifié" ? "Contacté" : "Qualifié";
    await statusButton.click();
    await page.getByRole("menuitemradio", { name: next }).click();
    try {
      await expect(page.getByText(`Statut changé\u00a0: ${next}`)).toBeVisible(AFTER_SERVER);
    } finally {
      // the menu stays open after a choice: the way back is one more click in it, even when the check above failed
      const back = page.getByRole("menuitemradio", { name: before });
      if (!(await back.isVisible())) await statusButton.click();
      await back.click();
    }
    await expect(page.getByText(`Statut changé\u00a0: ${before}`)).toBeVisible(AFTER_SERVER);

    await page.goto(`${PLAIN_LEAD}?brouillon=email`);
    await expect(page.getByRole("dialog").getByRole("button", { name: "Rédiger" })).toBeDisabled();
  });

  test("the replay plays, a journal row seeks, ×2 switches the speed", async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1296, height: 900 });
    await exploreDemo(page);

    await page.goto(REPLAY);
    await expect(page.getByText("Rediffusion", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Arrêter/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Prendre la main" })).toBeDisabled();

    const track = page.getByRole("slider", { name: "Position dans la rediffusion" });
    await expect(track).toHaveValue("0");
    await page.getByRole("button", { name: "Lire" }).click();
    await expect(page.getByRole("button", { name: "Mettre en pause" })).toBeVisible();
    await expect.poll(async () => Number(await track.inputValue()), AFTER_SERVER).toBeGreaterThan(0);

    await page.getByRole("button", { name: "Mettre en pause" }).click();
    const contactRow = page.getByRole("button", { name: /^1:44/ });
    await contactRow.click();
    await expect(track).toHaveValue("104");
    await expect(contactRow).toHaveAttribute("aria-current", "step");

    const double = page.getByRole("button", { name: "×2" });
    await double.click();
    await expect(double).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: `${SCREENSHOTS}/demo-replay.png`, fullPage: true });
    // until the recording is in public/demo, its two files answer 404 and the journal plays alone
    expect(errors.filter((error) => !error.includes("404 (Not Found)"))).toEqual([]);
  });

  test("«Créer un compte gratuit» signs out and opens the sign-up form", async ({ page }) => {
    await exploreDemo(page);
    await page.getByRole("note").getByRole("button", { name: "Créer un compte gratuit" }).click();
    await page.waitForURL("**/inscription", AFTER_SERVER);
    await page.goto("/recherches");
    await page.waitForURL("**/connexion", AFTER_SERVER);
  });
});
