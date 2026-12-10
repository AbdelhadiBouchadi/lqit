import { collectErrors, expect, freshCredentials, signUpThroughApi, stubSuggest, test } from "./support/auth";

const SCREENSHOTS = "test-results/screens";
const AFTER_SUBMIT = { timeout: 15_000 };

test.describe("target profiles", () => {
  test("create by hand, edit with a live panel, then delete with a confirm", async ({ page, signedIn }) => {
    void signedIn;
    // a long flow that already takes most of the default 30 s on a cold dev server
    test.slow();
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
    await expect(panel).toContainText("Les lieux de type Café");

    await page.getByLabel("Ville").click();
    await page.getByLabel("Ville").fill("Casa");
    await page.getByRole("option", { name: "Casablanca" }).click();
    await page.keyboard.press("Escape");
    await expect(panel).toContainText("dans un rayon de 15 km autour de Casablanca");
    await expect(panel).toContainText("puis leurs sites web");

    // five signal cards, all checked on a new profile; the scoring panel lists what each adds
    const scoring = page.getByRole("complementary", { name: "Comment ce profil note un lead" });
    await expect(page.getByRole("checkbox", { name: /Sans site|Site en panne|Site lent|Sans HTTPS|Réseaux sociaux seuls/ })).toHaveCount(5);
    await expect(page.getByText("5 sur 5 cochés")).toBeVisible();
    await expect(scoring).toContainText("Sans HTTPS");
    await page.getByRole("checkbox", { name: /Sans HTTPS/ }).uncheck();
    await expect(page.getByText("4 sur 5 cochés")).toBeVisible();
    await expect(scoring).not.toContainText("Sans HTTPS");
    await expect(scoring).toContainText("Site en panne");

    // the toast shows before the navigation and can expire while a slow dev server compiles the next route
    const added = expect(page.getByText("Profil ajouté")).toBeVisible(AFTER_SUBMIT);
    await page.getByRole("button", { name: "Créer le profil" }).click();
    await added;
    await expect(page).toHaveURL(/\/icp\/(?!nouveau$)[\w-]+$/, AFTER_SUBMIT);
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
    await expect(row).toContainText("Sans site");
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

  test("a refetch keeps the fields being typed and takes the others; a save leaves the form clean", async ({ page, signedIn }) => {
    void signedIn;
    // three saves across two tabs on the dev server
    test.setTimeout(90_000);
    await stubSuggest(page);
    await page.goto("/icp/nouveau");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Nom du profil").fill("Glaciers, Fès");
    await page.getByLabel("Secteurs").click();
    await page.getByLabel("Secteurs").fill("Glac");
    await page.getByRole("option", { name: /^Glacier/ }).click();
    await page.keyboard.press("Escape");
    await page.getByLabel("Ville").click();
    await page.getByLabel("Ville").fill("Fè");
    await page.getByRole("option", { name: "Fès" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Créer le profil" }).click();
    await expect(page).toHaveURL(/\/icp\/(?!nouveau$)[\w-]+$/, AFTER_SUBMIT);
    const url = new URL(page.url()).pathname;
    await page.waitForLoadState("networkidle");

    // tab A gets a fake clock once hydrated (earlier, the server and client clocks disagree), so the 30 s staleTime can pass
    const tabA = await page.context().newPage();
    await tabA.goto(url);
    await tabA.waitForLoadState("networkidle");
    await tabA.clock.install();
    const refetchA = async () => {
      await tabA.clock.fastForward("00:31");
      // the batch link groups it with other stale queries, so match it anywhere in the path
      const refetched = tabA.waitForResponse(/\/api\/trpc\/[^?]*icps\.getOne/);
      await tabA.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
      await refetched;
    };
    const radiusA = tabA.getByRole("combobox", { name: "Rayon" });
    await tabA.getByLabel("Nom du profil").fill("Glaciers et cafés, Fès");
    await expect(tabA.getByLabel("Nom du profil")).toHaveValue("Glaciers et cafés, Fès");

    // tab B saves another field
    await page.getByRole("combobox", { name: "Rayon" }).click();
    await page.getByRole("option", { name: "30 km" }).click();
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Profil enregistré")).toBeVisible(AFTER_SUBMIT);

    await refetchA();
    await expect(tabA.getByLabel("Nom du profil")).toHaveValue("Glaciers et cafés, Fès");
    await expect(radiusA).toContainText("30 km");

    await tabA.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(tabA.getByText("Profil enregistré")).toBeVisible(AFTER_SUBMIT);

    // clean after its own save: a later change from tab B reaches the name field too
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Nom du profil").fill("Glaciers, Fès et Meknès");
    await expect(page.getByLabel("Nom du profil")).toHaveValue("Glaciers, Fès et Meknès");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByText("Profil enregistré")).toBeVisible(AFTER_SUBMIT);
    await refetchA();
    await expect(tabA.getByLabel("Nom du profil")).toHaveValue("Glaciers, Fès et Meknès");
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
