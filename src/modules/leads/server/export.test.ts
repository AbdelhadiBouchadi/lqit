import { describe, expect, it, vi } from "vitest";

import { CSV_BOM } from "../lib/csv";
import { buildLeadsCsv, type ExportLead } from "./export";

vi.mock("@/database", () => ({ db: {} }));

// the export reads the snapshot's name only
const SNAPSHOT = { name: "Restaurants, Casablanca" } as NonNullable<ExportLead["search"]>["icpSnapshot"];
const OVERTURE_CREDIT = "Données\u00a0: Overture Maps";

const lead = (overrides: Partial<ExportLead> = {}): ExportLead => ({
  companyName: "Brasserie Lamia",
  category: "restaurant",
  address: "Rue Abou Hamed El Ghazali",
  neighbourhood: null,
  locality: "الدار البيضاء",
  cityKey: "casablanca",
  phones: ["+212 522 00 00 00"],
  emails: [],
  website: "https://brasserie-lamia.ma",
  socialLinks: [{ kind: "facebook", url: "https://facebook.com/lamia" }],
  score: 86,
  fitScore: 36,
  needScore: 50,
  status: "new",
  source: "overture",
  createdAt: new Date("2026-12-10T10:00:00Z"),
  signals: [{ kind: "website_slow", points: 20, params: { band: "poor" } }],
  icp: { name: "Restaurants sans site" },
  search: { icpSnapshot: SNAPSHOT, createdAt: new Date("2026-12-10T09:00:00Z") },
  ...overrides,
});

const lines = (csv: string) => csv.slice(CSV_BOM.length).split("\r\n");

describe("buildLeadsCsv", () => {
  it("writes French columns and never the raw Arabic locality", () => {
    const file = buildLeadsCsv([lead()], new Date("2026-12-11T12:00:00Z"));
    const [header, row] = lines(file.csv);
    expect(header?.startsWith("Entreprise;Catégorie;Adresse;Quartier;Ville")).toBe(true);
    expect(row).toContain("Casablanca");
    expect(row).not.toContain("الدار");
    expect(row).toContain("'+212 522 00 00 00");
    expect(row).toContain("Nouveau");
    expect(file.filename).toBe("lqit-leads-2026-12-11.csv");
    expect(file.count).toBe(1);
  });

  it("ends with the credits of the sources in the file", () => {
    const overture = lines(buildLeadsCsv([lead()], new Date()).csv);
    expect(overture).toContain(OVERTURE_CREDIT);
    expect(overture.some((line) => line.includes("OpenStreetMap"))).toBe(false);

    const both = lines(buildLeadsCsv([lead(), lead({ source: "osm" })], new Date()).csv);
    expect(both).toContain(OVERTURE_CREDIT);
    expect(both.some((line) => line.includes("OpenStreetMap") && line.includes("ODbL"))).toBe(true);
  });

  it("credits no real source for the demo's invented places", () => {
    const demo = lines(buildLeadsCsv([lead(), lead({ source: "osm" })], new Date(), true).csv);
    expect(demo).toContain("Données de démonstration");
    expect(demo).not.toContain(OVERTURE_CREDIT);
    expect(demo.some((line) => line.includes("ODbL"))).toBe(false);
  });
});
