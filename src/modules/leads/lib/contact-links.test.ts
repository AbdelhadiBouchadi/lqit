import { describe, expect, it } from "vitest";

import { placeLabel } from "@/lib/morocco-cities";

import { mailtoHref, mapHref, splitHighlight, telHref } from "./contact-links";

describe("telHref", () => {
  it("keeps digits and a leading plus", () => {
    expect(telHref("+212 522-00 00 00")).toBe("tel:+212522000000");
    expect(telHref("0522 00 00 00")).toBe("tel:0522000000");
  });

  it("drops anything that isn't a phone number", () => {
    expect(telHref("javascript:alert(1)")).toBeNull();
    expect(telHref("12")).toBeNull();
  });

  it("cuts an extension off instead of dialling it", () => {
    expect(telHref("0522000000 ext 12")).toBe("tel:0522000000");
    expect(telHref("0522 00 00 00 poste 4")).toBe("tel:0522000000");
    expect(telHref("0522000000 #12")).toBe("tel:0522000000");
  });

  it("shows a value with stray letters as text", () => {
    expect(telHref("0522 00 00 00 standard")).toBeNull();
  });
});

describe("mailtoHref", () => {
  it("links a real address only", () => {
    expect(mailtoHref("contact@lamia.ma")).toBe("mailto:contact@lamia.ma");
    expect(mailtoHref("contact@lamia.ma?subject=x")).toBeNull();
    expect(mailtoHref("pas une adresse")).toBeNull();
  });
});

describe("mapHref", () => {
  it("opens an OSM lead's own object", () => {
    expect(mapHref({ lat: 33.5, lon: -7.6, osmType: "node", osmId: 42 })).toBe("https://www.openstreetmap.org/node/42");
  });

  it("pins an Overture lead at its position", () => {
    expect(mapHref({ lat: 33.589, lon: -7.6321, osmType: null, osmId: null })).toBe(
      "https://www.openstreetmap.org/?mlat=33.589000&mlon=-7.632100#map=18/33.589000/-7.632100",
    );
  });

  it("gives nothing without a position", () => {
    expect(mapHref({ lat: null, lon: null, osmType: "bogus", osmId: 1 })).toBeNull();
  });
});

describe("splitHighlight", () => {
  it("cuts the quote around its highlight", () => {
    expect(splitHighlight("Site réalisé en 2016, © 2016", "© 2016")).toEqual([
      { text: "Site réalisé en 2016, ", marked: false },
      { text: "© 2016", marked: true },
    ]);
  });

  it("marks the right characters when lowercasing changes the length", () => {
    expect(splitHighlight("İstanbul © 2016", "© 2016")).toEqual([
      { text: "İstanbul ", marked: false },
      { text: "© 2016", marked: true },
    ]);
  });

  it("matches whatever the case and reads regex characters literally", () => {
    expect(splitHighlight("Tous droits réservés (c) 2015", "(C) 2015")).toEqual([
      { text: "Tous droits réservés ", marked: false },
      { text: "(c) 2015", marked: true },
    ]);
  });

  it("marks nothing when the highlight isn't in the quote", () => {
    expect(splitHighlight("Bienvenue", "© 2019")).toEqual([{ text: "Bienvenue", marked: false }]);
  });
});

describe("place line", () => {
  it("never shows an Arabic locality as is", () => {
    const label = placeLabel({ neighbourhood: null, locality: "الدار البيضاء", cityKey: null });
    expect(label).toEqual({ kind: "city", labelKey: "cities.casablanca" });
  });

  it("prefers the neighbourhood read on the site", () => {
    expect(placeLabel({ neighbourhood: "Maârif", locality: "الدار البيضاء", cityKey: "casablanca" })).toEqual({ kind: "text", text: "Maârif" });
  });

  it("drops an Arabic neighbourhood and falls back to the city", () => {
    const label = placeLabel({ neighbourhood: "المعاريف", locality: null, cityKey: "casablanca" });
    expect(label).toEqual({ kind: "city", labelKey: "cities.casablanca" });
  });
});
