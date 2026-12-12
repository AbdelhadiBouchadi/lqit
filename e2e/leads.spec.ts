import type { Page } from "@playwright/test";

import { collectErrors, expect, freshCredentials, signUpThroughApi, test } from "./support/auth";
import { deleteSearches, insertEmailDraft, insertIcp, insertLeads, insertSearches, type SeededLead } from "./support/db";

const SCREENSHOTS = "test-results/screens";
const ICP_NAME = "Restaurants sans site, Casablanca";

const LEADS: SeededLead[] = [
  { name: "Brasserie Lamia", fit: 36, need: 50, signals: [{ kind: "website_slow", points: 20 }, { kind: "website_no_https", points: 15 }], minutesAgo: 10 },
  { name: "Dar Zitoun", fit: 34, need: 50, domain: null, signals: [{ kind: "website_missing", points: 40 }, { kind: "social_only", points: 10 }], minutesAgo: 20 },
  { name: "Chez Hamid Grillades", fit: 30, need: 40, domain: null, status: "qualified", signals: [{ kind: "website_missing", points: 40 }], minutesAgo: 30 },
  { name: "Le Comptoir d'Anfa", fit: 37, need: 30, signals: [{ kind: "website_broken", points: 35 }], minutesAgo: 40 },
  { name: "Café Bahja", fit: 33, need: 20, signals: [{ kind: "website_slow", points: 20 }], minutesAgo: 50 },
  { name: "Snack Rayane", fit: 20, need: 10, domain: null, signals: [{ kind: "social_only", points: 10 }], minutesAgo: 60 },
];

const trpcCalls = (page: Page) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/trpc")) calls.push(request.url());
  });
  return calls;
};

// interacting before the streamed list hydrates makes React rebuild it in the browser: wait for the page to settle
const settle = (page: Page) => page.waitForLoadState("networkidle");
// the dev server compiles the tRPC route on its first call
const AFTER_SERVER = { timeout: 15_000 };

const seed = async (email: string, created: string[]) => {
  const icpId = await insertIcp(email, ICP_NAME);
  const [searchId] = await insertSearches(email, icpId, ICP_NAME, [{ status: "completed", countsTowardCap: false, leadsFound: LEADS.length }]);
  created.push(searchId!);
  const ids = await insertLeads(email, icpId, searchId!, LEADS);
  return { icpId, searchId: searchId!, ids };
};

test.describe("leads", () => {
  const created: string[] = [];
  test.afterEach(async () => {
    await deleteSearches(created.splice(0));
  });

  test("the filtered list renders on the server, with no tRPC call on first paint", async ({ page, signedIn }) => {
    await seed(signedIn.email, created);
    const errors = collectErrors(page);
    const calls = trpcCalls(page);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto("/leads?score=50&tri=score");
    await expect(page.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
    await expect(page.getByText("6 leads, dont 5 nouveaux.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Score ≥ 50/ })).toBeVisible();
    const rows = page.getByRole("row");
    await expect(rows.filter({ hasText: "Brasserie Lamia" })).toContainText("36 + 50");
    await expect(rows.filter({ hasText: "Dar Zitoun" })).toContainText("Pas de site");
    await expect(rows.filter({ hasText: "Snack Rayane" })).toHaveCount(0);
    await expect(page.getByText("الدار البيضاء")).toHaveCount(0);
    await expect(page.getByText("Données : Overture Maps").first()).toBeVisible();
    expect(calls).toEqual([]);
    await page.screenshot({ path: `${SCREENSHOTS}/leads-list.png`, fullPage: true });
    expect(errors).toEqual([]);
  });

  test("the signal filter and the sort live in the url and survive a reload", async ({ page, signedIn }) => {
    await seed(signedIn.email, created);
    await page.setViewportSize({ width: 1296, height: 900 });
    await page.goto("/leads");
    await settle(page);

    await page.getByRole("button", { name: "Signal" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Site lent" }).click();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/signal=website_slow/);
    await expect(page.getByRole("row").filter({ hasText: "Dar Zitoun" })).toHaveCount(0, AFTER_SERVER);

    await page.getByRole("combobox", { name: "Trier les leads" }).click();
    await page.getByRole("option", { name: "Tri : besoin" }).click();
    await expect(page).toHaveURL(/tri=need/);

    await page.reload();
    await expect(page.getByRole("button", { name: /Signal : Site lent/ })).toBeVisible();
    const names = await page.getByRole("row").locator("td:nth-child(2) .font-semibold").allTextContents();
    expect(names).toEqual(["Brasserie Lamia", "Café Bahja"]);
  });

  test("a status changes in place and «Annuler» puts it back", async ({ page, signedIn }) => {
    await seed(signedIn.email, created);
    await page.setViewportSize({ width: 1296, height: 900 });
    await page.goto("/leads");
    await settle(page);

    const row = page.getByRole("row").filter({ hasText: "Brasserie Lamia" });
    await row.getByRole("button", { name: /Changer le statut de Brasserie Lamia/ }).click();
    await page.getByRole("menuitemradio", { name: "Qualifié" }).click();
    await expect(page).toHaveURL(/\/leads$/);
    await expect(page.getByText("Statut changé : Qualifié")).toBeVisible(AFTER_SERVER);
    await expect(row).toContainText("Qualifié");

    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(row).toContainText("Nouveau");
  });

  test("selected leads are deleted together after a confirmation", async ({ page, signedIn }) => {
    await seed(signedIn.email, created);
    await page.setViewportSize({ width: 1296, height: 900 });
    await page.goto("/leads");
    await settle(page);

    for (const name of ["Café Bahja", "Snack Rayane"]) {
      await page.getByRole("row").filter({ hasText: name }).getByRole("checkbox").check();
    }
    await expect(page.getByRole("region", { name: "2 sélectionnés" })).toBeVisible();
    await page.getByRole("region", { name: "2 sélectionnés" }).getByRole("button", { name: "Supprimer" }).click();
    const confirm = page.getByRole("dialog", { name: "Supprimer 2 leads ?" });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Supprimer" }).click();
    await expect(page.getByText("2 leads supprimés")).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "Café Bahja" })).toHaveCount(0, AFTER_SERVER);
    await expect(page.getByText("4 leads, dont 3 nouveaux.")).toBeVisible();
  });

  test("next and previous stay within the filter", async ({ page, signedIn }) => {
    const { ids } = await seed(signedIn.email, created);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto(`/leads/${ids[0]}?score=50`);
    await expect(page.getByRole("heading", { level: 1, name: "Brasserie Lamia" })).toBeVisible();
    await expect(page.getByText("1 sur 5")).toBeVisible();
    await expect(page.getByRole("button", { name: "Lead précédent" })).toBeDisabled();
    await page.getByRole("button", { name: "Lead suivant" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Dar Zitoun" })).toBeVisible();
    await expect(page).toHaveURL(/score=50/);
    await expect(page.getByText("2 sur 5")).toBeVisible();
    await expect(page.getByText("Pourquoi ce lead")).toBeVisible();
    await expect(page.getByText("Trouvé par la recherche")).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/lead-detail.png`, fullPage: true });
  });

  test("the export dialog lists the file's columns", async ({ page, signedIn }) => {
    await seed(signedIn.email, created);
    await page.setViewportSize({ width: 1296, height: 900 });
    await page.goto("/leads?score=50");

    await page.getByRole("button", { name: "Exporter en CSV" }).click();
    const dialog = page.getByRole("dialog", { name: "Exporter 5 leads en CSV" });
    await expect(dialog).toContainText("Entreprise, Catégorie, Adresse, Quartier, Ville, Téléphone");
    await expect(dialog).toContainText("vérifiez-les avant d’appeler");
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Exporter" }).click();
    expect((await download).suggestedFilename()).toMatch(/^lqit-leads-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  test("a seeded draft opens from the url and «Copier» fills the clipboard", async ({ page, context, signedIn }) => {
    const { ids } = await seed(signedIn.email, created);
    await insertEmailDraft(signedIn.email, ids[0]!, "Votre site sur mobile", "Bonjour,\n\nVotre site met 6,8 s à s’afficher.\n\nStudio Nakhla");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto(`/leads/${ids[0]}?brouillon=email`);
    const sheet = page.getByRole("dialog", { name: "Brouillons pour Brasserie Lamia" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("textbox", { name: "Objet" })).toHaveValue("Votre site sur mobile");
    await sheet.getByRole("button", { name: "Copier" }).click();
    await expect(page.getByText("Brouillon copié, lead passé en Contacté")).toBeVisible();
    // the Windows clipboard hands text back with CRLF
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe("Votre site sur mobile\n\nBonjour,\n\nVotre site met 6,8 s à s’afficher.\n\nStudio Nakhla");
    await page.screenshot({ path: `${SCREENSHOTS}/drafts-email.png` });
  });

  test("typing goes on through another field's save, and «Copier» copies what the sheet shows", async ({ page, context, signedIn }) => {
    const { ids } = await seed(signedIn.email, created);
    await insertEmailDraft(signedIn.email, ids[0]!, "Votre site sur mobile", "Bonjour,\n\nVotre site met 6,8 s à s’afficher.");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto(`/leads/${ids[0]}?brouillon=email`);
    await settle(page);
    const sheet = page.getByRole("dialog", { name: "Brouillons pour Brasserie Lamia" });
    const subject = sheet.getByRole("textbox", { name: "Objet" });
    const body = sheet.getByRole("textbox", { name: "Message" });
    await subject.fill("Votre site, vu sur mobile");

    // leaving the subject saves it; the body keeps what is typed while that save and its refetch land
    const saved = page.waitForResponse(/\/api\/trpc\/[^?]*outreach\.update/, AFTER_SERVER);
    const refetched = page.waitForResponse(/\/api\/trpc\/[^?]*outreach\.getByLead/, AFTER_SERVER);
    await body.click();
    await body.press("Control+End");
    await body.pressSequentially("\n\nStudio Nakhla");
    await saved;
    await refetched;
    await expect(body).toHaveValue("Bonjour,\n\nVotre site met 6,8 s à s’afficher.\n\nStudio Nakhla");

    await sheet.getByRole("button", { name: "Copier" }).click();
    await expect(page.getByText("Brouillon copié, lead passé en Contacté")).toBeVisible();
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe(
      "Votre site, vu sur mobile\n\nBonjour,\n\nVotre site met 6,8 s à s’afficher.\n\nStudio Nakhla",
    );
  });

  test("another user's lead is not found", async ({ browser, baseURL, signedIn }) => {
    const { ids } = await seed(signedIn.email, created);
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await signUpThroughApi(otherPage, freshCredentials(), baseURL ?? "http://localhost:3000");

    await otherPage.goto(`/leads/${ids[0]}`);
    await expect(otherPage.getByText("Lead introuvable").first()).toBeVisible();
    await expect(otherPage.getByText("Brasserie Lamia")).toHaveCount(0);
    await other.close();
  });

  test("on a phone «Réinitialiser» also clears the source filter", async ({ page, signedIn }) => {
    await seed(signedIn.email, created);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/leads?source=overture&statut=qualified");
    await settle(page);

    await page.getByRole("button", { name: /Filtres/ }).click();
    await page.getByRole("button", { name: "Réinitialiser" }).click();
    await page.getByRole("button", { name: "Voir 6 leads" }).click();
    await expect(page).not.toHaveURL(/source=/);
    await expect(page).not.toHaveURL(/statut=/);
  });

  test("on a phone the list becomes cards", async ({ page, signedIn }) => {
    await seed(signedIn.email, created);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/leads");

    await expect(page.getByText("6 leads, triés par score total")).toBeVisible();
    const card = page.getByRole("listitem").filter({ hasText: "Brasserie Lamia" });
    await expect(card).toContainText("86");
    await expect(page.getByRole("table")).toBeHidden();
    await expect(page.getByRole("button", { name: /Filtres/ })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/leads-mobile.png`, fullPage: true });
  });
});
