import { describe, expect, it } from "vitest";

import { LOCALITY_FR, MOROCCO_CITIES, normalizeLocality, placeLabel } from "./morocco-cities";

const at = (locality: string | null, neighbourhood: string | null = null, cityKey: string | null = "meknes") =>
  placeLabel({ neighbourhood, locality, cityKey });

describe("placeLabel", () => {
  it("names a city Overture gave in Arabic with its French label", () => {
    expect(at("مكناس")).toEqual({ kind: "city", labelKey: "cities.meknes" });
    expect(at("الدار البيضاء", null, "casablanca")).toEqual({ kind: "city", labelKey: "cities.casablanca" });
  });

  it("matches Latin variants, accents and capitals", () => {
    expect(at("Meknes")).toEqual({ kind: "city", labelKey: "cities.meknes" });
    expect(at("Fez")).toEqual({ kind: "city", labelKey: "cities.fes" });
    expect(at("Tangier")).toEqual({ kind: "city", labelKey: "cities.tanger" });
    expect(at("CASABLANCA")).toEqual({ kind: "city", labelKey: "cities.casablanca" });
    expect(at("Kénitra")).toEqual({ kind: "city", labelKey: "cities.kenitra" });
  });

  it("unifies alef forms and drops Arabic diacritics", () => {
    expect(at("اكادير")).toEqual({ kind: "city", labelKey: "cities.agadir" });
    expect(at("مَكْنَاس")).toEqual({ kind: "city", labelKey: "cities.meknes" });
  });

  it("gives a nearby town its French spelling", () => {
    expect(at("تمارة", null, "rabat")).toEqual({ kind: "text", text: "Témara" });
    expect(at("عين حرودة", null, "casablanca")).toEqual({ kind: "text", text: "Aïn Harrouda" });
  });

  it("keeps the Latin part of a value that stacks scripts", () => {
    expect(at("Dar Bouazza ⴷⴰⵕ ⴱⵓⵄⵣⵣⴰ دار بوعزة", null, "casablanca")).toEqual({ kind: "text", text: "Dar Bouazza" });
    expect(at("Salé سلا", null, "rabat")).toEqual({ kind: "city", labelKey: "cities.sale" });
    expect(at("Tanger Boukhalef", null, "tanger")).toEqual({ kind: "text", text: "Tanger Boukhalef" });
  });

  it("falls back to the profile's city for an Arabic town it doesn't know", () => {
    expect(at("قرية مجهولة")).toEqual({ kind: "city", labelKey: "cities.meknes" });
  });

  it("puts the neighbourhood read on the site first, unless it's in Arabic", () => {
    expect(at("مكناس", "Hamria")).toEqual({ kind: "text", text: "Hamria" });
    expect(at("مكناس", "حمرية")).toEqual({ kind: "city", labelKey: "cities.meknes" });
  });

  it("gives nothing when nothing is known", () => {
    expect(placeLabel({ neighbourhood: null, locality: null, cityKey: null })).toBeNull();
    expect(placeLabel({ neighbourhood: " ", locality: "", cityKey: "nowhere" })).toBeNull();
  });

  it("never returns Arabic or Tifinagh script", () => {
    const script = /[\u0600-\u06FF\u2D30-\u2D7F]/;
    for (const value of [...Object.keys(LOCALITY_FR), ...MOROCCO_CITIES.flatMap((city) => city.aliases), "قرية", "ⵜⴰⴷⴷⴰⵔⵜ"]) {
      const label = placeLabel({ neighbourhood: null, locality: value, cityKey: null });
      if (label?.kind === "text") expect(label.text).not.toMatch(script);
    }
  });

  it("has no alias that two cities share", () => {
    const aliases = MOROCCO_CITIES.flatMap((city) => [...new Set(city.aliases.map(normalizeLocality))]);
    expect(new Set(aliases).size).toBe(aliases.length);
  });
});
