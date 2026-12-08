import { describe, expect, it } from "vitest";

import { decodeEntities, extractTitle, htmlToText } from "./html-to-text";

const HOME_FIXTURE = `<!doctype html>
<html lang="fr">
<head>
  <title>Atlas Emballage &ndash; Gobelets imprimés</title>
  <style>body { color: red }</style>
  <script>window.dataLayer = [];</script>
</head>
<body>
  <nav><a href="/">Accueil</a><a href="/produits">Produits</a></nav>
  <header><h1>Atlas Emballage</h1></header>
  <main>
    <h2>Votre logo sur nos gobelets,&nbsp;dès 1&nbsp;000 pièces.</h2>
    <p>Gobelets 8, 12 et 16&nbsp;oz, boîtes pâtissières, <strong>sacs kraft</strong> et couverts en bois.</p>
    <!-- <p>ancien texte caché</p> -->
    <p>Depuis 2014, notre atelier d&#39;A&iuml;n Seba&acirc; imprime pour les caf&eacute;s.</p>
    <form><input name="q"><button>Rechercher</button></form>
    <script type="application/ld+json">{"@type":"Organization"}</script>
    <svg><text>icône</text></svg>
  </main>
  <footer>© 2026 Atlas Emballage · Mentions légales</footer>
</body>
</html>`;

describe("htmlToText", () => {
  const text = htmlToText(HOME_FIXTURE);

  it("keeps headings and paragraphs, one per line", () => {
    expect(text.split("\n")).toEqual([
      "Atlas Emballage",
      "Votre logo sur nos gobelets, dès 1 000 pièces.",
      "Gobelets 8, 12 et 16 oz, boîtes pâtissières, sacs kraft et couverts en bois.",
      "Depuis 2014, notre atelier d'Aïn Sebaâ imprime pour les cafés.",
    ]);
  });

  it("drops scripts, styles, nav, footer, forms, svg and comments", () => {
    for (const hidden of ["dataLayer", "color: red", "Produits", "Mentions légales", "Rechercher", "icône", "caché", "Organization"]) {
      expect(text).not.toContain(hidden);
    }
  });

  it("cuts long pages on a word boundary", () => {
    const long = `<p>${"emballage ".repeat(2000)}</p>`;
    const cut = htmlToText(long, 100);
    expect(cut.length).toBeLessThanOrEqual(100);
    expect(cut.endsWith("emballage")).toBe(true);
  });

  it("drops an unclosed block to the end of the page", () => {
    expect(htmlToText("<p>Atlas Emballage</p><script>var x = 1;<p>jamais lu</p>")).toBe("Atlas Emballage");
    expect(htmlToText("<p>avant</p><!-- <p>commentaire ouvert</p>")).toBe("avant");
  });

  it("strips 1 MB of unclosed script openings in linear time", () => {
    const hostile = "<script>".repeat(Math.ceil((1024 * 1024) / 8));
    const started = performance.now();
    expect(htmlToText(`<p>Atlas</p>${hostile}`)).toBe("Atlas");
    expect(performance.now() - started).toBeLessThan(200);
  });

  // linear here is a few hundred ms; the old `<[^>]+>` took minutes on this input
  it("strips 1 MB of bare angle brackets without going quadratic", () => {
    const started = performance.now();
    htmlToText(`<p${"<".repeat(1024 * 1024)}`);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("never lets a tag through as text", () => {
    expect(htmlToText(`<p>a <img src=x onerror=alert(1)> b</p><p>1 < 2</p>`)).toBe("a b\n1 2");
  });
});

describe("decodeEntities", () => {
  it("decodes named, decimal and hex entities", () => {
    expect(decodeEntities("caf&eacute; &#233; &#xE9; &amp; &laquo;ok&raquo;")).toBe("café é é & «ok»");
  });

  it("leaves unknown or invalid entities alone", () => {
    expect(decodeEntities("&inconnu; &#0; &#x110000;")).toBe("&inconnu; &#0; &#x110000;");
  });
});

describe("extractTitle", () => {
  it("reads the title", () => {
    expect(extractTitle(HOME_FIXTURE)).toBe("Atlas Emballage – Gobelets imprimés");
    expect(extractTitle("<p>pas de titre</p>")).toBeNull();
  });
});
