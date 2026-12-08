import { describe, expect, it } from "vitest";

import { extractLinks, pickPages } from "./pick-pages";

const HOME = "https://atlas-emballage.ma/";

const homeWith = (...hrefs: string[]) => hrefs.map((href) => `<a class="nav" href="${href}">lien</a>`).join("\n");

describe("extractLinks", () => {
  it("resolves relative links and keeps the same domain only", () => {
    const links = extractLinks(
      homeWith(
        "/produits",
        "a-propos",
        "https://www.atlas-emballage.ma/contact",
        "https://facebook.com/atlas",
        "mailto:contact@atlas-emballage.ma",
        "tel:+212522000000",
        "javascript:void(0)",
        "/catalogue.pdf",
        "/livraison#tarifs",
        "/produits?page=2",
      ),
      HOME,
    );
    expect(links).toEqual([
      "https://atlas-emballage.ma/produits",
      "https://atlas-emballage.ma/a-propos",
      "https://www.atlas-emballage.ma/contact",
      "https://atlas-emballage.ma/livraison",
    ]);
  });

  it("reads unquoted href values", () => {
    expect(extractLinks(`<a href=/produits>x</a><a class=nav href=a-propos title=x>y</a>`, HOME)).toEqual([
      "https://atlas-emballage.ma/produits",
      "https://atlas-emballage.ma/a-propos",
    ]);
  });

  it("decodes entities in href", () => {
    expect(extractLinks(`<a href="/qui-sommes-nous?a=1&amp;b=2">x</a>`, HOME)).toEqual([
      "https://atlas-emballage.ma/qui-sommes-nous",
    ]);
  });
});

describe("pickPages", () => {
  it("picks up to four pages by french and english keywords, one per kind first", () => {
    const picked = pickPages(
      homeWith("/", "/blog", "/contact", "/produits/gobelets", "/produits", "/a-propos", "/services", "/livraison", "/en/about"),
      HOME,
    );
    expect(picked).toEqual([
      "https://atlas-emballage.ma/a-propos",
      "https://atlas-emballage.ma/produits",
      "https://atlas-emballage.ma/services",
      "https://atlas-emballage.ma/livraison",
    ]);
  });

  it("fills with the next best when there are few kinds", () => {
    expect(pickPages(homeWith("/produits/sacs-kraft", "/produits", "/produits/gobelets"), HOME)).toEqual([
      "https://atlas-emballage.ma/produits",
      "https://atlas-emballage.ma/produits/gobelets",
      "https://atlas-emballage.ma/produits/sacs-kraft",
    ]);
  });

  it("ignores pages with no keyword and the home page", () => {
    expect(pickPages(homeWith("/", "/blog", "/recrutement", "https://atlas-emballage.ma"), HOME)).toEqual([]);
  });

  it("matches keywords as whole path segments", () => {
    expect(pickPages(homeWith("/surproduits", "/qui-sommes-nous.html"), HOME)).toEqual([
      "https://atlas-emballage.ma/qui-sommes-nous.html",
    ]);
  });
});
