import { describe, expect, it } from "vitest";

import { SLOW_FETCH_FAIR_MS, SLOW_FETCH_MS, SLOW_LCP_FAIR_MS, SLOW_LCP_MS } from "@/modules/icps/constants";

import { detectSignals, isParkedOrEmpty, MIN_SITE_TEXT_CHARS, type SiteCheck, topSignal } from "./site-signals";

const check = (overrides: Partial<SiteCheck> = {}): SiteCheck => ({
  url: "https://a.ma/",
  finalUrl: "https://a.ma/",
  ok: true,
  failure: null,
  status: 200,
  https: true,
  elapsedMs: 800,
  lcpMs: 1500,
  lcpSource: "pagespeed",
  ...overrides,
});

const kinds = (signals: { kind: string }[]) => signals.map((signal) => signal.kind);
const facebook = { kind: "facebook" as const, url: "https://facebook.com/a" };
const instagram = { kind: "instagram" as const, url: "https://instagram.com/a" };
const tiktok = { kind: "tiktok" as const, url: "https://tiktok.com/@a" };
const linktree = { kind: "link_in_bio" as const, url: "https://linktr.ee/a" };
const noSite = (socials: { kind: "facebook" | "instagram" | "tiktok" | "link_in_bio" | "whatsapp" | "other"; url: string }[]) =>
  detectSignals({ ownSite: null, socials, check: null });
const social = (signals: ReturnType<typeof detectSignals>) => signals.find((signal) => signal.kind === "social_only");

describe("detectSignals", () => {
  it("a place with no site and no social page is only website_missing", () => {
    expect(kinds(detectSignals({ ownSite: null, socials: [], check: null }))).toEqual(["website_missing"]);
  });

  it("a place with only a Facebook page is also social_only, at the one-network grade", () => {
    const signals = noSite([facebook]);
    expect(kinds(signals)).toEqual(["website_missing", "social_only"]);
    expect(signals.map((signal) => signal.points)).toEqual([40, 10]);
    expect(signals[1]).toMatchObject({ url: facebook.url, summaryKey: "signals.summary.socialOnly", summaryParams: { kind: "facebook" } });
  });

  it("counts networks, not links: two Facebook urls are still one network", () => {
    expect(social(noSite([facebook, { kind: "facebook", url: "https://fb.com/a" }]))?.points).toBe(10);
  });

  it("two or more networks reach 15 and name them in the summary", () => {
    const two = social(noSite([instagram, facebook]));
    expect(two).toMatchObject({ points: 15, summaryKey: "signals.summary.socialOnlyMany", summaryParams: { first: "facebook", second: "instagram", more: 0 } });
    expect(two?.params).toMatchObject({ networks: 2, linkInBio: false });
    expect(social(noSite([facebook, instagram, tiktok]))?.summaryParams).toMatchObject({ more: 1 });
  });

  it("a link-in-bio page is the top grade, whatever else is listed", () => {
    const signal = social(noSite([facebook, linktree]));
    expect(signal).toMatchObject({ points: 20, url: linktree.url, summaryKey: "signals.summary.socialOnlyLinkInBio", params: { linkInBio: true } });
  });

  it("a link we can't name still counts as one network", () => {
    expect(social(noSite([{ kind: "other", url: "https://youtube.com/@a" }]))).toMatchObject({ points: 10, summaryParams: { kind: "other" } });
  });

  it("a healthy fast https site raises nothing", () => {
    expect(detectSignals({ ownSite: "https://a.ma", socials: [], check: check() })).toEqual([]);
  });

  it("an http error is broken, with the status in the summary", () => {
    const [signal] = detectSignals({ ownSite: "https://a.ma", socials: [], check: check({ ok: false, failure: "httpError", status: 503, lcpMs: null }) });
    expect(signal?.kind).toBe("website_broken");
    expect(signal?.summaryParams).toEqual({ status: 503 });
  });

  it.each(["robotsBlocked", "blocked", "tooLarge", "notHtml"] as const)("%s is not the site's fault", (failure) => {
    expect(detectSignals({ ownSite: "https://a.ma", socials: [], check: check({ ok: false, failure, lcpMs: null }) })).toEqual([]);
  });

  it("a parked domain is broken", () => {
    expect(kinds(detectSignals({ ownSite: "https://a.ma", socials: [], check: check({ ok: false, failure: "parked", lcpMs: null }) }))).toEqual([
      "website_broken",
    ]);
  });

  it("an http-only site is website_no_https", () => {
    expect(kinds(detectSignals({ ownSite: "http://a.ma", socials: [], check: check({ https: false }) }))).toEqual(["website_no_https"]);
  });

  it("slow follows Google's PageSpeed bands: 20 over 4 s, 10 over 2.5 s, nothing below", () => {
    const slow = (lcpMs: number, lcpSource: "pagespeed" | "fetch" = "pagespeed") =>
      detectSignals({ ownSite: "https://a.ma", socials: [], check: check({ lcpMs, lcpSource }) })[0];
    expect(slow(SLOW_LCP_MS + 1)).toMatchObject({ kind: "website_slow", points: 20, params: { band: "poor", source: "pagespeed" } });
    expect(slow(SLOW_LCP_MS)).toMatchObject({ points: 10, params: { band: "fair" } });
    expect(slow(SLOW_LCP_FAIR_MS + 1)).toMatchObject({ points: 10, sourceKind: "pagespeed" });
    expect(slow(SLOW_LCP_FAIR_MS)).toBeUndefined();
  });

  it("our own timing, when PageSpeed fails, has lower lines: 20 over 3 s, 10 over 2 s", () => {
    const slow = (lcpMs: number) => detectSignals({ ownSite: "https://a.ma", socials: [], check: check({ lcpMs, lcpSource: "fetch" }) })[0];
    expect(slow(SLOW_FETCH_MS + 1)).toMatchObject({ points: 20, sourceKind: "website", summaryKey: "signals.summary.websiteSlowFetch" });
    expect(slow(SLOW_FETCH_FAIR_MS + 1)).toMatchObject({ points: 10, params: { band: "fair" } });
    expect(slow(SLOW_FETCH_FAIR_MS)).toBeUndefined();
  });

  it("a site whose only links go to Facebook is social_only from the site, at the top grade", () => {
    const signals = detectSignals({ ownSite: "https://a.ma", socials: [], check: check(), siteOnlyLinksSocial: facebook });
    expect(signals).toMatchObject([{ kind: "social_only", sourceKind: "website", points: 20 }]);
  });

  it("flat signals carry their full points", () => {
    expect(detectSignals({ ownSite: "http://a.ma", socials: [], check: check({ https: false, ok: false, failure: "httpError", status: 500, lcpMs: null }) })).toMatchObject([
      { kind: "website_broken", points: 35 },
      { kind: "website_no_https", points: 15 },
    ]);
  });
});

describe("isParkedOrEmpty", () => {
  it("spots a parked page in French and English", () => {
    expect(isParkedOrEmpty("Ce domaine est à vendre. Contactez-nous.")).toBe("parked");
    expect(isParkedOrEmpty("Buy this domain today")).toBe("parked");
  });

  it("a page with almost no text is empty", () => {
    expect(isParkedOrEmpty("Accueil")).toBe("empty");
    expect(isParkedOrEmpty("Café Atlas ".repeat(MIN_SITE_TEXT_CHARS))).toBeNull();
  });
});

describe("topSignal", () => {
  it("picks the signal that reached the most points", () => {
    expect(topSignal([{ kind: "website_no_https", points: 15 }, { kind: "website_missing", points: 40 }, { kind: "social_only", points: 20 }])).toBe("website_missing");
    expect(topSignal([{ kind: "website_slow", points: 10 }, { kind: "website_no_https", points: 15 }])).toBe("website_no_https");
    expect(topSignal([])).toBeNull();
  });
});
