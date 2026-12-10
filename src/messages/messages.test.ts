import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "./fr.json";

const t = createTranslator({ locale: "fr", messages });
const NB = "\u00a0";

describe("count messages", () => {
  it("reading sites says when there is nothing to read, or nothing was read", () => {
    const line = (read: number, planned: number) => t("searches.run.messages.readSites", { read, planned });
    expect(line(0, 0)).toBe("Aucun site à lire.");
    expect(line(0, 1)).toBe("Aucun site lu sur 1.");
    expect(line(0, 2)).toBe("Aucun site lu sur 2.");
    expect(line(1, 2)).toBe("1 site lu sur 2.");
    expect(line(2, 2)).toBe("2 sites lus sur 2.");
  });

  it("saving names the leads it compared against, or none", () => {
    const line = (existing: number) => t("searches.run.messages.save", { existing });
    expect(line(0)).toBe("Aucun lead existant à comparer");
    expect(line(1)).toBe("Comparé à votre seul lead existant");
    expect(line(2)).toBe("Comparé à vos 2 leads existants");
  });

  it("the OpenStreetMap top-up agrees with each count", () => {
    const line = (found: number, added: number) => t("searches.run.messages.topUp", { found, target: 20, added });
    expect(line(0, 0)).toBe(`Peu de lieux dans cette zone${NB}: aucun trouvé pour 20 visés. OpenStreetMap n’en a ajouté aucun.`);
    expect(line(1, 1)).toBe(`Peu de lieux dans cette zone${NB}: 1 trouvé pour 20 visés. OpenStreetMap en a ajouté 1.`);
    expect(line(2, 2)).toBe(`Peu de lieux dans cette zone${NB}: 2 trouvés pour 20 visés. OpenStreetMap en a ajouté 2.`);
  });

  it("finding places stops at «Aucun lieu trouvé.» when there are none", () => {
    const line = (found: number) => t("searches.run.messages.queryPlaces", { found, withWebsite: 1, withSocial: 0 });
    expect(line(0)).toBe("Aucun lieu trouvé.");
    expect(line(1)).toBe("1 lieu trouvé, dont 1 avec un site déclaré et 0 avec une page Facebook ou Instagram.");
    expect(line(2)).toMatch(/^2 lieux trouvés, dont/);
  });

  it("checking sites agrees «lent» with its own count", () => {
    const line = (checked: number, slow: number) => t("searches.run.messages.checkSites", { checked, broken: 0, slow, noHttps: 0 });
    expect(line(0, 0)).toBe("Aucun site à tester.");
    expect(line(1, 1)).toBe(`1 site testé${NB}: 0 en panne, 1 lent, 0 sans HTTPS.`);
    expect(line(2, 0)).toBe(`2 sites testés${NB}: 0 en panne, 0 lent, 0 sans HTTPS.`);
    expect(line(2, 2)).toBe(`2 sites testés${NB}: 0 en panne, 2 lents, 0 sans HTTPS.`);
  });
});

describe("signal summaries", () => {
  it("names the social network in French, never the raw key", () => {
    expect(t("signals.summary.socialOnly", { kind: "facebook" })).toBe("Une page Facebook, pas de site");
    expect(t("signals.summary.socialOnly", { kind: "whatsapp" })).toBe("Un numéro WhatsApp, pas de site");
    expect(t("signals.summary.socialOnly", { kind: "other" })).toBe("Une page sur un réseau social, pas de site");
    expect(t("signals.summary.socialOnlyFromSite", { kind: "instagram" })).toBe("Le site renvoie seulement vers un compte Instagram");
  });

  it("lists two networks, then counts the rest", () => {
    const many = (more: number) => t("signals.summary.socialOnlyMany", { first: "facebook", second: "instagram", more });
    expect(many(0)).toBe("Présent sur Facebook et Instagram, pas de site");
    expect(many(1)).toBe("Présent sur Facebook, Instagram et un autre réseau, pas de site");
    expect(many(2)).toBe("Présent sur Facebook, Instagram et 2 autres réseaux, pas de site");
  });

  it("graded signals read «jusqu’à»", () => {
    expect(t.markup("icps.pointsUpTo", { points: 20, num: (chunks) => `[${chunks}]` })).toBe("jusqu’à [+20]");
  });
});
