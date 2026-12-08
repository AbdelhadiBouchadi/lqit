import { collectErrors, expect, freshCredentials, signUpThroughApi, stubSuggest, test } from "./support/auth";

const SCREENSHOTS = "test-results/screens";
const AFTER_SUBMIT = { timeout: 15_000 };

test.describe("target profiles", () => {
  test("create by hand, edit with a live panel, then delete with a confirm", async ({ page, signedIn }) => {
    void signedIn;
    const errors = collectErrors(page);
    await stubSuggest(page);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto("/icp");
    await expect(page).toHaveTitle("Profils cibles · Lqit");
    await expect(page.getByRole("heading", { level: 1, name: "Profils cibles" })).toBeVisible();
    await expect(page.getByText("Aucun profil cible pour l’instant")).toBeVisible();
    await page.getByRole("button", { name: "Créer à la main" }).click();

    await expect(page).toHaveURL(/\/icp\/nouveau$/, AFTER_SUBMIT);
    await expect(page.getByRole("heading", { level: 1, name: "Nouveau profil" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Fil d’Ariane" })).toContainText("Nouveau profil");

    // nothing filled: the schema's French messages, nothing sent
    await page.getByRole("button", { name: "Créer le profil" }).click();
    await expect(page.getByText("Ce champ est obligatoire.")).toBeVisible();
    await expect(page.getByText("Choisissez au moins un secteur.").first()).toBeVisible();

    const panel = page.getByRole("complementary", { name: "Ce que Lqit va chercher" });
    await page.getByLabel("Nom du profil").fill("Cafés à emporter, Casablanca");
    await page.getByLabel("Secteurs").click();
    await page.getByLabel("Secteurs").fill("Caf");
    await page.getByRole("option", { name: /^Café/ }).click();
    await page.keyboard.press("Escape");
    await expect(panel).toContainText("Les lieux tagués amenity=cafe");

    await page.getByLabel("Ville").click();
    await page.getByLabel("Ville").fill("Casa");
    await page.getByRole("option", { name: "Casablanca" }).click();
    await page.keyboard.press("Escape");
    await expect(panel).toContainText("dans un rayon de 15 km autour de Casablanca");
    await expect(panel).toContainText("website ou contact:website");

    await page.getByRole("checkbox", { name: /Vente à emporter/ }).check();
    await expect(panel).toContainText("takeaway=yes");
    // stars only exist for hotels
    await expect(page.getByRole("checkbox", { name: /3 ou 4 étoiles/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Créer le profil" }).click();
    await expect(page).toHaveURL(/\/icp\/(?!nouveau$)[\w-]+$/, AFTER_SUBMIT);
    await expect(page.getByText("Profil ajouté")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Cafés à emporter, Casablanca" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Fil d’Ariane" })).toContainText("Cafés à emporter, Casablanca");
    await expect(page.locator("[data-slot=sidebar]").first().getByRole("link", { name: "Profils cibles" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    // the panel follows the form before anything is saved
    await page.getByRole("combobox", { name: "Rayon" }).click();
    await page.getByRole("option", { name: "30 km" }).click();
    await expect(panel).toContainText("dans un rayon de 30 km autour de Casablanca");
    await page.getByLabel("Nom du profil").fill("Cafés et snacks, Casablanca");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Profil enregistré")).toBeVisible(AFTER_SUBMIT);
    await expect(page.getByRole("heading", { level: 1, name: "Cafés et snacks, Casablanca" })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/icp-edit.png`, fullPage: true });

    await page.goto("/icp");
    const row = page.getByRole("row", { name: /Cafés et snacks, Casablanca/ });
    await expect(row).toContainText("Casablanca, 30 km");
    await expect(row).toContainText("Vente à emporter");
    await expect(page.locator("[data-slot=sidebar]").first().getByRole("link", { name: "Profils cibles" })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/icp-list.png`, fullPage: true });
    await row.click();

    await expect(page).toHaveURL(/\/icp\/(?!nouveau$)[\w-]+$/, AFTER_SUBMIT);
    await page.getByRole("button", { name: "Supprimer" }).click();
    const dialog = page.getByRole("dialog", { name: "Supprimer ce profil ?" });
    await expect(dialog).toContainText("Les leads déjà trouvés sont gardés.");
    await dialog.getByRole("button", { name: "Garder" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Supprimer" }).click();
    await page.getByRole("dialog", { name: "Supprimer ce profil ?" }).getByRole("button", { name: "Supprimer" }).click();
    await expect(page).toHaveURL(/\/icp$/, AFTER_SUBMIT);
    await expect(page.getByText("Profil supprimé")).toBeVisible();
    await expect(page.getByText("Aucun profil cible pour l’instant")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("another user opening the profile's url gets the not-found state", async ({ page, signedIn, browser, baseURL }) => {
    void signedIn;
    await stubSuggest(page);
    await page.goto("/icp/nouveau");
    await page.getByLabel("Nom du profil").fill("Boulangeries, Rabat");
    await page.getByLabel("Secteurs").click();
    await page.getByLabel("Secteurs").fill("Boulang");
    await page.getByRole("option", { name: /^Boulangerie/ }).click();
    await page.keyboard.press("Escape");
    await page.getByLabel("Ville").click();
    await page.getByLabel("Ville").fill("Rabat");
    await page.getByRole("option", { name: "Rabat" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Créer le profil" }).click();
    await expect(page).toHaveURL(/\/icp\/(?!nouveau$)[\w-]+$/, AFTER_SUBMIT);
    const ownUrl = new URL(page.url()).pathname;

    const other = await browser.newContext({
      baseURL,
      locale: "fr-MA",
      extraHTTPHeaders: { "x-forwarded-for": `10.9.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 254) + 1}` },
    });
    const otherPage = await other.newPage();
    await signUpThroughApi(otherPage, freshCredentials(), baseURL ?? "http://localhost:3000");
    await otherPage.goto(ownUrl);
    await expect(otherPage.getByText("Profil introuvable").first()).toBeVisible();
    await expect(otherPage.getByText("Boulangeries, Rabat")).toHaveCount(0);
    await expect(otherPage.getByRole("button", { name: "Supprimer" })).toHaveCount(0);
    await other.close();
  });
});
