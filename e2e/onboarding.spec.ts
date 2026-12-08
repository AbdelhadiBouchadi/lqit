import { collectErrors, DATABASE_SKIP_REASON, expect, hasDatabase, stubSuggest, test } from "./support/auth";

// the ai path needs Trigger.dev and model keys, so CI only covers the manual path

const SCREENSHOTS = "test-results/screens";
const AFTER_SUBMIT = { timeout: 15_000 };

test.describe("onboarding", () => {
  test.skip(!hasDatabase, DATABASE_SKIP_REASON);

  test("step 1 validates the address in French before calling the server", async ({ page, signedIn }) => {
    void signedIn;
    const drafts: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("businessProfile.draftFromUrl")) drafts.push(request.url());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/bienvenue");
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveTitle("Bienvenue · Lqit");
    await expect(page.getByRole("navigation", { name: "Étapes de l’inscription" })).toBeVisible();
    await expect(page.getByText("Accueil, à propos, produits : 5 pages au maximum, environ 20 secondes.")).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/bienvenue-site.png` });

    const address = page.getByLabel("Adresse de votre site");
    await page.getByRole("button", { name: "Analyser" }).click();
    await expect(page.getByText("Ce champ est obligatoire.")).toBeVisible();

    await address.fill("127.0.0.1");
    await page.getByRole("button", { name: "Analyser" }).click();
    await expect(page.getByText("Saisissez une adresse de site valide, par exemple atlas-emballage.ma.")).toBeVisible();
    expect(drafts).toEqual([]);
  });

  test("«Remplir à la main», save, then skip step 3: /recherches with the company in the sidebar", async ({ page, signedIn }) => {
    void signedIn;
    const errors = collectErrors(page);
    await stubSuggest(page);

    await page.goto("/bienvenue");
    await page.getByRole("button", { name: "Pas de site ? Remplir à la main" }).click();

    await expect(page).toHaveURL(/\/bienvenue\?etape=profil$/, AFTER_SUBMIT);
    await expect(page.getByRole("heading", { level: 1, name: "Décrivez votre entreprise" })).toBeVisible();
    await expect(page.getByTestId("ai-badge")).toHaveCount(0);
    await expect(page.getByText("Vous remplissez votre profil à la main.", { exact: false })).toBeVisible();

    // nothing typed: both required fields complain, nothing is sent
    await page.getByRole("button", { name: "Enregistrer et continuer" }).click();
    await expect(page.getByText("Ce champ est obligatoire.")).toHaveCount(2);

    await page.getByLabel("Nom de l’entreprise").fill("Menuiserie Benjelloun");
    await page.getByLabel("Ce que vous vendez").fill("Comptoirs et étagères en bois massif pour cafés et boutiques.");
    await page.getByLabel("Vos clients aujourd’hui").fill("Cafés qui ouvrent à Fès.");
    const strengths = page.getByLabel("Points forts");
    await strengths.fill("Pose comprise");
    await strengths.press("Enter");
    await strengths.fill("Devis sous 48 h");
    await strengths.press("Enter");
    await expect(page.getByRole("button", { name: "Retirer Pose comprise" })).toBeVisible();

    await page.getByLabel("Zone desservie").click();
    await page.getByLabel("Zone desservie").fill("Fè");
    await page.getByRole("option", { name: "Fès" }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Retirer Fès" })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/bienvenue-profil-main.png`, fullPage: true });

    await page.getByRole("button", { name: "Enregistrer et continuer" }).click();
    await expect(page).toHaveURL(/\/bienvenue\?etape=cible$/, AFTER_SUBMIT);
    await expect(page.getByText("Profil enregistré")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Votre premier profil cible" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Étapes de l’inscription" }).locator("[aria-current=step]")).toContainText(
      "Premier profil cible",
    );
    await expect(page.getByRole("button", { name: "Créer à la main" })).toHaveAttribute("href", "/icp/nouveau");
    // the screenshot hides the caret with an inline style, which reads as a hydration mismatch if it lands first
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${SCREENSHOTS}/bienvenue-cible.png`, fullPage: true });

    await page.getByRole("button", { name: "Passer cette étape" }).click();
    await expect(page).toHaveURL(/\/recherches$/, AFTER_SUBMIT);
    await expect(page.locator("[data-slot=sidebar]").first()).toContainText("Menuiserie Benjelloun");

    // onboarding is done: /bienvenue sends the user on
    await page.goto("/bienvenue");
    await expect(page).toHaveURL(/\/recherches$/);

    // /entreprise shows what was saved, under «Mon entreprise»
    await page.goto("/entreprise");
    await expect(page.getByRole("heading", { level: 1, name: "Mon entreprise" })).toBeVisible();
    await expect(page.getByLabel("Nom de l’entreprise")).toHaveValue("Menuiserie Benjelloun");
    await expect(page.getByRole("navigation", { name: "Fil d’Ariane" })).toContainText("Mon entreprise");
    await expect(page.locator("[data-slot=sidebar]").first().getByRole("link", { name: "Mon entreprise" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.screenshot({ path: `${SCREENSHOTS}/entreprise-desktop.png`, fullPage: true });
    expect(errors).toEqual([]);
  });

  test("/entreprise saves an edit and the sidebar follows", async ({ page, signedIn }) => {
    void signedIn;
    await stubSuggest(page);
    await page.goto("/bienvenue");
    await page.getByRole("button", { name: "Pas de site ? Remplir à la main" }).click();
    await page.getByLabel("Nom de l’entreprise").fill("Atlas Emballage");
    await page.getByLabel("Ce que vous vendez").fill("Gobelets en carton imprimés.");
    await page.getByRole("button", { name: "Enregistrer et continuer" }).click();
    await expect(page).toHaveURL(/\/bienvenue\?etape=cible$/, AFTER_SUBMIT);

    await page.goto("/entreprise");
    await page.getByLabel("Nom de l’entreprise").fill("Atlas Emballage SARL");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Profil enregistré")).toBeVisible(AFTER_SUBMIT);
    await expect(page.locator("[data-slot=sidebar]").first()).toContainText("Atlas Emballage SARL");
  });
});
