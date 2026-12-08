import { describe, expect, it } from "vitest";

import { DAILY_DRAFT_CAP_PER_USER, STALE_CLAIM_MS } from "../constants";
import { businessProfileFormSchema, draftFromUrlSchema, normalizeWebsiteUrl, withScheme } from "../schemas";
import { mergeDraft, type ProfileFieldValues, recomputeAiFields } from "./ai-fields";
import { draftsLeftToday, getDraftRefusal, isDraftRunning, isStaleClaim, moroccoDay, staleClaimCutoff } from "./draft-cap";

const DRAFT: ProfileFieldValues = {
  companyName: "Atlas Emballage",
  offer: "Gobelets en carton imprimés",
  currentCustomers: "Cafés et snacks",
  strengths: ["Logo imprimé dès 1 000 pièces", "Papier certifié FSC"],
  serviceArea: ["casablanca", "rabat"],
};

describe("url normalisation", () => {
  it("adds https:// to a bare domain", () => {
    expect(withScheme("atlas-emballage.ma")).toBe("https://atlas-emballage.ma");
    expect(withScheme("http://atlas-emballage.ma")).toBe("http://atlas-emballage.ma");
  });

  it("keeps https:// and the host only", () => {
    expect(normalizeWebsiteUrl("http://WWW.Atlas-Emballage.ma/produits?x=1")).toBe("https://www.atlas-emballage.ma");
  });

  it.each([
    ["atlas-emballage.ma", "https://atlas-emballage.ma"],
    ["  https://atlas-emballage.ma/a-propos ", "https://atlas-emballage.ma"],
    ["http://café.ma", "https://xn--caf-dma.ma"],
  ])("accepts %s", (input, expected) => {
    expect(draftFromUrlSchema.parse({ websiteUrl: input })).toEqual({ websiteUrl: expected });
  });

  it.each([
    ["", "validation.required"],
    ["atlas", "validation.invalidWebsite"],
    ["127.0.0.1", "validation.invalidWebsite"],
    ["http://169.254.169.254", "validation.invalidWebsite"],
    ["localhost:3000", "validation.invalidWebsite"],
    ["[::1]", "validation.invalidWebsite"],
    ["ftp://atlas-emballage.ma", "validation.invalidWebsite"],
    ["javascript:alert(1)", "validation.invalidWebsite"],
  ])("refuses %j with a message key", (input, key) => {
    const result = draftFromUrlSchema.safeParse({ websiteUrl: input });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(key);
  });
});

describe("businessProfileFormSchema", () => {
  const valid = {
    websiteUrl: "",
    companyName: " Atlas Emballage ",
    offer: "Gobelets",
    currentCustomers: "",
    strengths: ["FSC", "FSC"],
    serviceArea: ["casablanca"],
  };

  it("saves a hand-filled profile without a website", () => {
    expect(businessProfileFormSchema.parse(valid)).toEqual({
      websiteUrl: null,
      companyName: "Atlas Emballage",
      offer: "Gobelets",
      currentCustomers: null,
      strengths: ["FSC"],
      serviceArea: ["casablanca"],
    });
  });

  it("refuses a city outside the list and more than 8 strengths", () => {
    expect(businessProfileFormSchema.safeParse({ ...valid, serviceArea: ["paris"] }).success).toBe(false);
    expect(
      businessProfileFormSchema.safeParse({ ...valid, strengths: Array.from({ length: 9 }, (_, i) => `force ${i}`) })
        .success,
    ).toBe(false);
  });
});

describe("recomputeAiFields", () => {
  it("keeps untouched fields and drops edited ones", () => {
    const next: ProfileFieldValues = { ...DRAFT, offer: "Gobelets et sacs kraft", serviceArea: ["rabat", "casablanca"] };
    expect(recomputeAiFields(["companyName", "offer", "serviceArea"], DRAFT, next)).toEqual([
      "companyName",
      "serviceArea",
    ]);
  });

  it("treats a removed chip as an edit", () => {
    expect(recomputeAiFields(["strengths"], DRAFT, { ...DRAFT, strengths: ["Papier certifié FSC"] })).toEqual([]);
  });

  it("never adds a field that wasn't drafted", () => {
    expect(recomputeAiFields([], DRAFT, DRAFT)).toEqual([]);
  });
});

describe("mergeDraft", () => {
  const empty: ProfileFieldValues = { companyName: null, offer: null, currentCustomers: null, strengths: [], serviceArea: [] };

  it("fills an empty profile and marks every drafted field", () => {
    expect(mergeDraft(empty, [], DRAFT)).toEqual({ values: DRAFT, aiFields: ["companyName", "offer", "currentCustomers", "strengths", "serviceArea"] });
  });

  it("keeps what the user wrote", () => {
    const current = { ...DRAFT, offer: "Mon offre à moi" };
    const { values, aiFields } = mergeDraft(current, ["companyName"], { ...DRAFT, companyName: "Atlas", offer: "Autre" });
    expect(values.offer).toBe("Mon offre à moi");
    expect(values.companyName).toBe("Atlas");
    expect(aiFields).toEqual(["companyName"]);
  });

  it("keeps a drafted value and its badge when the new draft leaves that field empty", () => {
    const { values, aiFields } = mergeDraft(DRAFT, ["companyName", "offer"], { ...DRAFT, offer: null, companyName: "Atlas" });
    expect(values.offer).toBe(DRAFT.offer);
    expect(values.companyName).toBe("Atlas");
    expect(aiFields).toEqual(["companyName", "offer"]);
  });

  it("leaves a field alone when the draft has nothing for it", () => {
    const { values, aiFields } = mergeDraft(empty, [], { ...empty, companyName: "Atlas" });
    expect(values).toEqual({ ...empty, companyName: "Atlas" });
    expect(aiFields).toEqual(["companyName"]);
  });
});

const NOW = new Date("2026-12-08T10:00:00Z");
const CLAIM = { draftRunId: "run_1", updatedAt: NOW };

describe("daily draft cap", () => {
  it("gives the calendar day in Morocco as YYYY-MM-DD", () => {
    expect(moroccoDay(new Date("2026-12-08T10:00:00Z"))).toBe("2026-12-08");
    // a time zone 10 hours ahead is already on the next day: the result follows Casablanca, not the machine
    expect(moroccoDay(new Date("2026-12-08T20:00:00Z"))).toBe("2026-12-08");
  });

  it("resets on a new day", () => {
    expect(draftsLeftToday({ draftDay: "2026-12-07", draftCount: DAILY_DRAFT_CAP_PER_USER }, "2026-12-08")).toBe(
      DAILY_DRAFT_CAP_PER_USER,
    );
    expect(
      getDraftRefusal({ ...CLAIM, draftStatus: "failed", draftDay: "2026-12-07", draftCount: 3 }, "2026-12-08", NOW),
    ).toBeNull();
  });

  it("refuses at the cap", () => {
    expect(
      getDraftRefusal({ ...CLAIM, draftStatus: "ready", draftDay: "2026-12-08", draftCount: 3 }, "2026-12-08", NOW),
    ).toBe("dailyLimit");
    expect(
      getDraftRefusal({ ...CLAIM, draftStatus: "ready", draftDay: "2026-12-08", draftCount: 2 }, "2026-12-08", NOW),
    ).toBeNull();
  });

  it("refuses while a draft runs, before the cap", () => {
    expect(getDraftRefusal({ ...CLAIM, draftStatus: "drafting", draftDay: null, draftCount: 0 }, "2026-12-08", NOW)).toBe(
      "drafting",
    );
  });

  it("lets a stale claim be taken over", () => {
    const stale = { draftStatus: "drafting" as const, draftRunId: null, updatedAt: new Date(NOW.getTime() - STALE_CLAIM_MS - 1) };
    expect(getDraftRefusal({ ...stale, draftDay: null, draftCount: 0 }, "2026-12-08", NOW)).toBeNull();
  });
});

describe("isStaleClaim", () => {
  const old = new Date(NOW.getTime() - STALE_CLAIM_MS - 1);

  it("is a drafting row with no run id, untouched for longer than the limit", () => {
    expect(isStaleClaim({ draftStatus: "drafting", draftRunId: null, updatedAt: old }, NOW)).toBe(true);
    expect(isDraftRunning({ draftStatus: "drafting", draftRunId: null, updatedAt: old }, NOW)).toBe(false);
  });

  it("is not a fresh claim, a claim with a run id, or a row that isn't drafting", () => {
    expect(isStaleClaim({ draftStatus: "drafting", draftRunId: null, updatedAt: NOW }, NOW)).toBe(false);
    expect(isStaleClaim({ draftStatus: "drafting", draftRunId: "run_1", updatedAt: old }, NOW)).toBe(false);
    expect(isStaleClaim({ draftStatus: "failed", draftRunId: null, updatedAt: old }, NOW)).toBe(false);
    expect(isDraftRunning({ draftStatus: "drafting", draftRunId: null, updatedAt: NOW }, NOW)).toBe(true);
  });

  it("uses the same cutoff as the sql condition", () => {
    expect(staleClaimCutoff(NOW).getTime()).toBe(NOW.getTime() - STALE_CLAIM_MS);
  });
});
