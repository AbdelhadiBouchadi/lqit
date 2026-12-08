import { describe, expect, it } from "vitest";

import { displayUrl, safeExternalUrl } from "./safe-url";

describe("safeExternalUrl", () => {
  it("keeps http and https links", () => {
    expect(safeExternalUrl("https://atlas-emballage.ma/produits")).toBe("https://atlas-emballage.ma/produits");
    expect(safeExternalUrl("http://cafe-bloom.ma")).toBe("http://cafe-bloom.ma/");
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://atlas-emballage.ma",
  ])("refuses %s", (raw) => {
    expect(safeExternalUrl(raw)).toBeNull();
  });

  it("refuses credentials in the url", () => {
    expect(safeExternalUrl("https://user:pass@atlas-emballage.ma")).toBeNull();
    expect(safeExternalUrl("https://user@atlas-emballage.ma")).toBeNull();
  });

  it("refuses relative and empty values", () => {
    expect(safeExternalUrl("/produits")).toBeNull();
    expect(safeExternalUrl("atlas-emballage.ma")).toBeNull();
    expect(safeExternalUrl("")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});

describe("displayUrl", () => {
  it("drops the scheme, www and trailing slash", () => {
    expect(displayUrl("https://www.atlas-emballage.ma/")).toBe("atlas-emballage.ma");
    expect(displayUrl("https://atlas-emballage.ma/a-propos/")).toBe("atlas-emballage.ma/a-propos");
  });
});
