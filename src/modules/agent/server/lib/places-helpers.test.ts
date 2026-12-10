import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { boundingBox, haversineKm } from "@/lib/geo";
import { type PlacesArea, primaryCategoryMatch } from "@/lib/places";

import { toCandidate } from "../sources/overture";
import type { CandidatePlace } from "../sources/types";
import { dedupePlaces, normalizeName } from "./dedupe-places";
import { buildOverpassQuery, parseOverpassElements } from "./overpass-query";
import { findContacts, findCopyrightExcerpt, findSocialLinks, normalizePhone, verifiedYear } from "./site-contacts";

vi.mock("@/database", () => ({ db: {} }));

const CASA = { lat: 33.5731, lon: -7.5898 };

const place = (overrides: Partial<CandidatePlace>): CandidatePlace => ({
  source: "overture",
  categoryMatch: "primary",
  overtureId: "o1",
  osmType: null,
  osmId: null,
  name: "Café Atlas",
  category: "cafe",
  address: null,
  locality: "Casablanca",
  ...CASA,
  websites: [],
  socials: [],
  phones: [],
  emails: [],
  confidence: 0.9,
  updatedAt: null,
  ...overrides,
});

describe("geo", () => {
  it("measures Casablanca to Mohammedia at about 22 km", () => {
    expect(haversineKm(CASA, { lat: 33.6866, lon: -7.3829 })).toBeCloseTo(22.7, 0);
  });

  it("draws a box that contains the whole circle", () => {
    const box = boundingBox(CASA, 10);
    expect(haversineKm(CASA, { lat: box.maxLat, lon: CASA.lon })).toBeCloseTo(10, 1);
    expect(haversineKm(CASA, { lat: CASA.lat, lon: box.maxLon })).toBeCloseTo(10, 1);
  });
});

describe("dedupePlaces", () => {
  it("drops the same name a few metres away, Overture first", () => {
    const kept = dedupePlaces([place({}), place({ source: "osm", overtureId: null, osmId: 1, name: "Le café atlas", lat: CASA.lat + 0.0002 })]);
    expect(kept.map((item) => item.source)).toEqual(["overture"]);
  });

  it("keeps two branches with one name in different streets", () => {
    expect(dedupePlaces([place({}), place({ overtureId: "o2", lat: CASA.lat + 0.01 })])).toHaveLength(2);
  });

  it("drops a second listing of the same website", () => {
    const kept = dedupePlaces([
      place({ websites: ["https://www.atlas.ma"] }),
      place({ overtureId: "o2", name: "Atlas Maârif", lat: CASA.lat + 0.05, websites: ["atlas.ma/contact"] }),
    ]);
    expect(kept).toHaveLength(1);
  });

  it("normalizes names without accents and filler words", () => {
    expect(normalizeName("Chez L'Pâtisserie  Amal")).toBe("patisserie amal");
  });
});

describe("Overpass", () => {
  const area: PlacesArea = { cityKey: "casablanca", ...CASA, radiusKm: 5, box: boundingBox(CASA, 5) };

  it("asks for named places with the sector tags around the city", () => {
    const query = buildOverpassQuery([{ key: "amenity", value: "cafe" }, { key: "shop", value: null }], area, 40);
    expect(query).toContain('nwr["amenity"="cafe"]["name"](around:5000,33.5731,-7.5898);');
    expect(query).toContain('nwr["shop"]["name"](around:5000,33.5731,-7.5898);');
    expect(query).toContain("out center tags 40;");
  });

  it("escapes a quote in a tag value", () => {
    expect(buildOverpassQuery([{ key: "name", value: 'a"b' }], area, 1)).toContain('"a\\"b"');
  });

  it("reads nodes and way centres, and skips nameless or broken elements", () => {
    const places = parseOverpassElements(
      {
        elements: [
          { type: "node", id: 1, lat: 33.5, lon: -7.6, tags: { name: "Café A", website: "a.ma;b.ma", phone: "0522000000" } },
          { type: "way", id: 2, center: { lat: 33.6, lon: -7.5 }, tags: { name: "Café B", "contact:facebook": "https://facebook.com/b" } },
          { type: "node", id: 3, lat: 33.5, lon: -7.6, tags: {} },
          { type: "node", id: "x" },
        ],
      },
      () => "cafe",
    );
    expect(places.map((item) => [item.osmType, item.osmId, item.name])).toEqual([
      ["node", 1, "Café A"],
      ["way", 2, "Café B"],
    ]);
    expect(places[0]?.websites).toEqual(["a.ma", "b.ma"]);
    expect(places[1]?.socials).toEqual(["https://facebook.com/b"]);
  });

  it("marks every OSM place as matched on its own category", () => {
    const [found] = parseOverpassElements({ elements: [{ type: "node", id: 1, lat: 33.5, lon: -7.6, tags: { name: "Café A" } }] }, () => "cafe");
    expect(found?.categoryMatch).toBe("primary");
  });

  it("returns nothing for an answer it can't read", () => {
    expect(parseOverpassElements("<html>", () => null)).toEqual([]);
  });
});

describe("site contacts", () => {
  it.each([
    ["0522-12-34-56", "+212522123456"],
    ["0522 1234", null],
    ["0522 123 456", "+212522123456"],
    ["+212 6 12 34 56 78", "+212612345678"],
    ["00212612345678", "+212612345678"],
  ])("normalizes %s", (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });

  it("finds phones and emails once each, never an image name", () => {
    const contacts = findContacts([
      { url: "https://a.ma/", text: "Appelez le 0612 34 56 78 ou contact@a.ma. logo@2x.png" },
      { url: "https://a.ma/contact", text: "Tél. +212 612 345 678, contact@A.ma" },
    ]);
    expect(contacts).toEqual([
      { kind: "phone", value: "+212612345678", url: "https://a.ma/" },
      { kind: "email", value: "contact@a.ma", url: "https://a.ma/" },
    ]);
  });

  it("finds outbound social links, relative or not, and ignores maps and own pages", () => {
    const html = `<a href="https://www.facebook.com/atlas">fb</a><a href='/contact'>c</a><a href="https://maps.google.com/?q=1">m</a><a href="https://wa.me/212612345678">wa</a>`;
    expect(findSocialLinks(html, "https://a.ma/").map((link) => link.kind)).toEqual(["social", "messaging"]);
  });

  it("quotes the copyright line and checks the year the model read", () => {
    expect(findCopyrightExcerpt("Accueil … © 2019 Café Atlas. Tous droits réservés.", 200)?.highlight).toBe("© 2019");
    expect(findCopyrightExcerpt("Pas de mention", 200)).toBeNull();
    expect(verifiedYear(2019, "© 2019")).toBe(2019);
    expect(verifiedYear(2018, "© 2019")).toBeNull();
  });
});

describe("category match", () => {
  const row = {
    id: "o1",
    name: "Café Atlas",
    basic_category: "restaurant",
    taxonomy_primary: "restaurant",
    address: null,
    locality: null,
    lat: 33.5,
    lon: -7.6,
    websites: [],
    socials: [],
    phones: [],
    emails: [],
    confidence: 0.8,
    source_updated_at: null,
  };

  it("reads primary when the place's own category matched, alternate otherwise", () => {
    expect(toCandidate({ ...row, primary_match: true }).categoryMatch).toBe("primary");
    expect(toCandidate({ ...row, primary_match: false }).categoryMatch).toBe("alternate");
  });

  it("computes it in the same query from basic_category and taxonomy_primary only", () => {
    const query = { categories: ["cafe", "tea_room"], osmTags: [], areas: [], minConfidence: 0.5, limit: 10 };
    const { sql, params } = new PgDialect().sqlToQuery(primaryCategoryMatch(query));
    expect(sql).toContain("p.basic_category = any(");
    expect(sql).toContain("p.taxonomy_primary = any(");
    expect(sql).not.toContain("taxonomy_alternates");
    expect(params).toEqual(["cafe", "tea_room", "cafe", "tea_room"]);
  });
});
