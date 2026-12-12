import { describe, expect, it } from "vitest";

import { CSV_BOM, escapeCsvCell, toCsv } from "./csv";

describe("escapeCsvCell", () => {
  it("leaves plain text alone", () => {
    expect(escapeCsvCell("Brasserie Lamia")).toBe("Brasserie Lamia");
    expect(escapeCsvCell(86)).toBe("86");
    expect(escapeCsvCell(-5)).toBe("-5");
    expect(escapeCsvCell(null)).toBe("");
  });

  it("quotes separators, quotes and line breaks", () => {
    expect(escapeCsvCell("Maârif; Casablanca")).toBe('"Maârif; Casablanca"');
    expect(escapeCsvCell('Le "Comptoir"')).toBe('"Le ""Comptoir"""');
    expect(escapeCsvCell("ligne\nsuivante")).toBe('"ligne\nsuivante"');
  });

  it("defuses formulas planted in text", () => {
    expect(escapeCsvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(escapeCsvCell("+212 522 00 00 00")).toBe("'+212 522 00 00 00");
    expect(escapeCsvCell("@cmd")).toBe("'@cmd");
    expect(escapeCsvCell("-1")).toBe("'-1");
  });
});

describe("toCsv", () => {
  it("starts with the BOM, uses «;» and CRLF, and puts the credits after a blank line", () => {
    const csv = toCsv(["Entreprise", "Score"], [["Café Bahja", 53]], ["Données : Overture Maps", "© les contributeurs d’OpenStreetMap, licence ODbL"]);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    expect(csv.slice(1).split("\r\n")).toEqual([
      "Entreprise;Score",
      "Café Bahja;53",
      "",
      "Données : Overture Maps",
      "© les contributeurs d’OpenStreetMap, licence ODbL",
      "",
    ]);
  });

  it("has no blank line without credits", () => {
    expect(toCsv(["A"], [["b"]])).toBe(`${CSV_BOM}A\r\nb\r\n`);
  });
});
