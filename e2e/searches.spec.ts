import { deleteSearches, insertIcp, insertSearches } from "./support/db";
import { collectErrors, expect, test } from "./support/auth";

const SCREENSHOTS = "test-results/screens";
const ICP_NAME = "Restaurants sans site, Casablanca";

test.describe("lead searches", () => {
  const created: string[] = [];
  test.afterEach(async () => {
    await deleteSearches(created.splice(0));
  });

  test("the launch page recaps an Overture search and credits the data", async ({ page, signedIn }) => {
    const errors = collectErrors(page);
    const icpId = await insertIcp(signedIn.email, ICP_NAME);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto(`/recherches/nouvelle?icp=${icpId}`);
    await expect(page).toHaveTitle("Nouvelle recherche · Lqit");
    await expect(page.getByRole("heading", { level: 1, name: "Nouvelle recherche" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Fil d’Ariane" })).toContainText("Nouvelle recherche");
    await expect(page.getByRole("radio", { name: new RegExp(ICP_NAME) })).toBeChecked();

    await expect(page.getByText("Overture Maps", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Source principale : lieux ouverts du Maroc, mis à jour chaque mois")).toBeVisible();
    await expect(page.getByText("En complément, si la zone a peu de lieux")).toBeVisible();

    const recap = page.getByRole("complementary", { name: "Récapitulatif" });
    await expect(recap).toContainText(ICP_NAME);
    await expect(recap).toContainText("Overture Maps, sites web");
    await expect(recap).toContainText("20 leads");
    await expect(recap).toContainText("0 sur 3");
    await expect(page.getByText("Données : Overture Maps").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Lancer la recherche" })).toBeEnabled();
    await page.screenshot({ path: `${SCREENSHOTS}/new-search.png`, fullPage: true });
    expect(errors).toEqual([]);
  });

  test("three counting searches today reach the user cap", async ({ page, signedIn }) => {
    const icpId = await insertIcp(signedIn.email, ICP_NAME);
    created.push(
      ...(await insertSearches(signedIn.email, icpId, ICP_NAME, [
        { status: "completed", countsTowardCap: true, leadsFound: 12 },
        { status: "completed", countsTowardCap: true, leadsFound: 4 },
        { status: "canceled", countsTowardCap: true },
      ])),
    );

    await page.goto("/recherches/nouvelle");
    await expect(page.getByText("Limite du jour atteinte.")).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Récapitulatif" })).toContainText("3 sur 3");
    await expect(page.getByRole("button", { name: "Lancer la recherche" })).toBeDisabled();
    await page.screenshot({ path: `${SCREENSHOTS}/new-search-user-cap.png`, fullPage: true });
  });

  test("a search that ended with no lead, or failed, doesn't block the next", async ({ page, signedIn }) => {
    const icpId = await insertIcp(signedIn.email, ICP_NAME);
    const ids = await insertSearches(signedIn.email, icpId, ICP_NAME, [
      { status: "completed", countsTowardCap: true, leadsFound: 9 },
      { status: "completed", countsTowardCap: true, leadsFound: 3 },
      { status: "completed", countsTowardCap: false, errorKey: "errors.searches.noPlaces" },
      { status: "failed", countsTowardCap: false, errorKey: "errors.searches.placesUnavailable" },
    ]);
    created.push(...ids);
    const empty = ids[2];

    await page.goto("/recherches/nouvelle");
    await expect(page.getByRole("complementary", { name: "Récapitulatif" })).toContainText("2 sur 3");
    await expect(page.getByRole("button", { name: "Lancer la recherche" })).toBeEnabled();

    await page.goto(`/recherches/${empty}`);
    await expect(page.getByRole("heading", { level: 1, name: ICP_NAME })).toBeVisible();
    await expect(page.getByText("Aucun lead enregistré.")).toBeVisible();
    await expect(page.getByText("Cette recherche ne compte pas dans votre limite du jour.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Annuler la recherche" })).toHaveCount(0);
  });

  test("the list shows each search and opens its run page", async ({ page, signedIn }) => {
    const icpId = await insertIcp(signedIn.email, ICP_NAME);
    const [id] = await insertSearches(signedIn.email, icpId, ICP_NAME, [{ status: "completed", countsTowardCap: true, leadsFound: 7 }]);
    created.push(id!);

    await page.goto("/recherches");
    await expect(page.getByRole("heading", { level: 1, name: "Recherches" })).toBeVisible();
    const row = page.getByRole("row", { name: new RegExp(ICP_NAME) });
    await expect(row).toContainText("Terminée");
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/recherches/${id}$`));
    await expect(page.getByRole("navigation", { name: "Fil d’Ariane" })).toContainText(ICP_NAME);
    await expect(page.getByText("leads trouvés")).toBeVisible();
  });

  test("an unknown search id shows the not-found state", async ({ page, signedIn }) => {
    void signedIn;
    await page.goto("/recherches/inconnue");
    await expect(page.getByText("Recherche introuvable").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Retour aux recherches" })).toBeVisible();
  });
});
