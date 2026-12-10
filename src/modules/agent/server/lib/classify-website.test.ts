import { describe, expect, it } from "vitest";

import { classifyWebsite, normalizeDomain, parseLooseUrl, sortUrls } from "./classify-website";

describe("classifyWebsite", () => {
  it.each([
    ["https://www.cafe-atlas.ma", "own_site"],
    ["cafe-atlas.ma", "own_site"],
    ["https://facebook.com/cafeatlas", "social"],
    ["https://m.facebook.com/cafeatlas", "social"],
    ["https://fb.me/cafeatlas", "social"],
    ["https://www.instagram.com/cafeatlas/", "social"],
    ["https://linktr.ee/cafeatlas", "link_in_bio"],
    ["https://wa.me/212600000000", "messaging"],
    ["https://maps.google.com/?cid=1", "map"],
    ["https://www.google.com/maps/place/x", "map"],
    ["https://goo.gl/maps/abc", "map"],
    ["https://bit.ly/abc", "unknown"],
    ["https://sites.google.com/view/cafe", "unknown"],
  ])("%s is %s", (url, kind) => {
    expect(classifyWebsite(url)?.kind).toBe(kind);
  });

  it("names the social network for the lead's icon", () => {
    expect(classifyWebsite("https://fb.me/x")?.social).toBe("facebook");
    expect(classifyWebsite("https://instagram.com/x")?.social).toBe("instagram");
    expect(classifyWebsite("https://wa.me/1")?.social).toBe("whatsapp");
  });

  it("refuses what is not a web address", () => {
    expect(classifyWebsite("")).toBeNull();
    expect(classifyWebsite("not a url")).toBeNull();
    expect(classifyWebsite("mailto:a@b.ma")).toBeNull();
    expect(classifyWebsite("localhost")).toBeNull();
  });
});

describe("parseLooseUrl", () => {
  it("adds https to a bare domain", () => {
    expect(parseLooseUrl("www.example.ma")?.href).toBe("https://www.example.ma/");
  });
});

describe("normalizeDomain", () => {
  it("drops www and the scheme, so two listings of one site match", () => {
    expect(normalizeDomain("http://WWW.Cafe-Atlas.ma/menu")).toBe("cafe-atlas.ma");
    expect(normalizeDomain("cafe-atlas.ma")).toBe("cafe-atlas.ma");
  });
});

describe("sortUrls", () => {
  it("keeps the first own site and every social link once", () => {
    const sorted = sortUrls([
      "https://facebook.com/a",
      "https://a.ma",
      "https://b.ma",
      "https://facebook.com/a",
      "https://maps.google.com/?cid=1",
      "https://wa.me/1",
    ]);
    expect(sorted.ownSite?.url).toBe("https://a.ma/");
    expect(sorted.socials.map((item) => item.kind)).toEqual(["social", "messaging"]);
  });
});
