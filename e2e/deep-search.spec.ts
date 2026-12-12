import type { Page } from "@playwright/test";

import { collectErrors, expect, test } from "./support/auth";
import { deleteSearches, insertDeepBatch, insertIcp, insertLeads, insertSearches, type SeededLead } from "./support/db";

const SCREENSHOTS = "test-results/screens";
const ICP_NAME = "Restaurants sans site, Casablanca";

const LEADS: SeededLead[] = [
  { name: "Brasserie Lamia", fit: 36, need: 20, signals: [{ kind: "website_slow", points: 20 }], minutesAgo: 10 },
  { name: "Le Comptoir d'Anfa", fit: 37, need: 15, signals: [{ kind: "website_no_https", points: 15 }], minutesAgo: 20 },
  { name: "Café Bahja", fit: 33, need: 20, signals: [{ kind: "website_slow", points: 20 }], minutesAgo: 30 },
];

const trpcCalls = (page: Page) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/trpc")) calls.push(request.url());
  });
  return calls;
};

const seed = async (email: string, created: string[]) => {
  const icpId = await insertIcp(email, ICP_NAME);
  const [searchId] = await insertSearches(email, icpId, ICP_NAME, [{ status: "completed", countsTowardCap: false, leadsFound: LEADS.length }]);
  created.push(searchId!);
  const ids = await insertLeads(email, icpId, searchId!, LEADS);
  return { searchId: searchId!, ids };
};

// no spec starts a real analysis: the rows are written as a finished or paused run leaves them
test.describe("deep search", () => {
  const created: string[] = [];
  test.afterEach(async () => {
    await deleteSearches(created.splice(0));
  });

  test("a finished batch renders its summary on the server, with no tRPC call on first paint", async ({ page, signedIn }) => {
    const { searchId, ids } = await seed(signedIn.email, created);
    const batchId = await insertDeepBatch(signedIn.email, searchId, [
      {
        leadId: ids[0]!,
        status: "done",
        scoreBefore: 56,
        scoreAfter: 91,
        evidence: { url: "https://brasserie-lamia.test/reservation", excerpt: "404. Page introuvable." },
      },
      { leadId: ids[1]!, status: "done", scoreBefore: 52, scoreAfter: 52 },
    ]);
    const errors = collectErrors(page);
    const calls = trpcCalls(page);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto(`/recherches/${searchId}/analyse?lot=${batchId}`);
    await expect(page.getByRole("heading", { name: "Analyse approfondie terminée" })).toBeVisible();
    await expect(page.getByText("Brasserie Lamia").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Voir les leads analysés" })).toBeVisible();
    await expect(page.getByText("Analyses du jour")).toBeVisible();
    await expect(page.getByRole("button", { name: "Prendre la main" })).toHaveCount(0);
    expect(calls).toEqual([]);
    await page.screenshot({ path: `${SCREENSHOTS}/deep-done.png`, fullPage: true });
    expect(errors).toEqual([]);
  });

  test("the lead page shows the analysed badge, the panel and the evidence with its screenshot", async ({ page, signedIn }) => {
    const { searchId, ids } = await seed(signedIn.email, created);
    await insertDeepBatch(signedIn.email, searchId, [
      {
        leadId: ids[0]!,
        status: "done",
        scoreBefore: 56,
        scoreAfter: 91,
        evidence: { url: "https://brasserie-lamia.test/reservation", excerpt: "404. Page introuvable." },
      },
    ]);
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto(`/leads/${ids[0]}`);
    await expect(page.getByText("Analysée en direct").first()).toBeVisible();
    await expect(page.getByText("Pages visitées")).toBeVisible();
    await expect(page.getByText("404. Page introuvable.")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Agrandir la capture de la page" }).click();
    await expect(page.getByRole("dialog", { name: "Capture de la page" })).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("img")).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: `${SCREENSHOTS}/deep-lead-evidence.png` });
    expect(errors).toEqual([]);
  });

  test("the budget shows what is left, then disables the launch once the day's two analyses are used", async ({ page, signedIn }) => {
    const { searchId, ids } = await seed(signedIn.email, created);
    await page.setViewportSize({ width: 1296, height: 900 });

    await page.goto(`/leads/${ids[2]}`);
    await expect(page.getByRole("button", { name: "Lancer l’analyse" })).toBeVisible();
    await expect(page.getByText(/Il vous reste \d analyses? aujourd’hui\./)).toBeVisible();

    await insertDeepBatch(signedIn.email, searchId, [
      { leadId: ids[0]!, status: "done", scoreBefore: 56, scoreAfter: 56 },
      { leadId: ids[1]!, status: "done", scoreBefore: 52, scoreAfter: 52 },
    ]);
    await page.reload();
    await expect(page.getByText("Vos 2 analyses du jour sont utilisées.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Lancer l’analyse" })).toBeDisabled();
  });

  test("a paused analysis offers the take-over on a computer and never on a phone", async ({ page, signedIn }) => {
    const { searchId, ids } = await seed(signedIn.email, created);
    const batchId = await insertDeepBatch(signedIn.email, searchId, [
      { leadId: ids[0]!, status: "waiting_user", scoreBefore: 56, pauseReason: "bot_check" },
    ]);
    await page.setViewportSize({ width: 1296, height: 900 });
    await page.goto(`/recherches/${searchId}/analyse?lot=${batchId}`);
    await expect(page.getByText("Vérification anti-robot.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Prendre la main" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Passer" })).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOTS}/deep-your-turn.png` });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.getByText("Pour prendre la main, ouvrez cette page sur un ordinateur.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Prendre la main" })).toHaveCount(0);
    await page.screenshot({ path: `${SCREENSHOTS}/deep-mobile.png`, fullPage: true });
  });

  test("taking over a paused analysis shows the hand-back at once", async ({ page, signedIn }) => {
    const { searchId, ids } = await seed(signedIn.email, created);
    const batchId = await insertDeepBatch(signedIn.email, searchId, [
      { leadId: ids[0]!, status: "waiting_user", scoreBefore: 56, pauseReason: "bot_check" },
    ]);
    await page.setViewportSize({ width: 1296, height: 900 });
    await page.goto(`/recherches/${searchId}/analyse?lot=${batchId}`);
    await page.getByRole("button", { name: "Prendre la main" }).click();
    await expect(page.getByRole("button", { name: "Rendre la main" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Prendre la main" })).toHaveCount(0);
  });
});
