import { NextIntlClientProvider } from "next-intl";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import messages from "@/messages/fr.json";

import type { DeepAnalysis, DeepBudget } from "../types";
import { DoneSummary } from "./done-summary";

const analysis = (id: string, status: DeepAnalysis["status"]) =>
  ({
    id,
    leadId: `lead-${id}`,
    searchId: "s1",
    batchId: "b1",
    position: 0,
    status,
    control: "agent",
    pauseReason: null,
    steps: [
      { at: 10, kind: "finding", messageKey: "link_broken", params: {} },
      { at: 20, kind: "error", messageKey: "notSaved", params: {} },
    ],
    scoreBefore: 50,
    scoreAfter: 50,
    browserSeconds: 60,
    pagesVisited: 2,
    startedAt: null,
    endedAt: null,
    errorKey: null,
    createdAt: new Date("2026-12-13T10:00:00Z"),
    companyName: `Entreprise ${id}`,
    leadScore: 50,
    deepSignals: [],
  }) as unknown as DeepAnalysis;

const budget = { userToday: 1, userCap: 2, month: 3, monthCap: 20 } as DeepBudget;

const render = (rows: DeepAnalysis[]) =>
  renderToString(
    <NextIntlClientProvider locale="fr" messages={messages} timeZone="Africa/Casablanca">
      <DoneSummary searchId="s1" analyses={rows} budget={budget} />
    </NextIntlClientProvider>,
  );

describe("DoneSummary", () => {
  it("promises the analysis back only on the row that really gave it back", () => {
    const html = render([analysis("a", "failed"), analysis("b", "canceled")]);
    expect(html.match(/rendue/g)).toHaveLength(1);
    expect(html).toContain("Les preuves trouvées n’ont pas pu être enregistrées.");
  });

  it("shows no finding from a journal whose save failed", () => {
    expect(render([analysis("b", "canceled")])).not.toContain("preuve ajoutée");
  });
});
