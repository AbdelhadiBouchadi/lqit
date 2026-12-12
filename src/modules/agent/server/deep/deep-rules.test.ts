import { describe, expect, it } from "vitest";

import { createAllowList, isGoogleHost, socialPageOf } from "./allow-list";
import { findingDisplay, scoreFindings } from "./findings";
import { isHttpError, PAGE_STATES, pauseFor } from "./page-check";
import { contactPathsOf, firstSocialResult, snippetAround, unwrapResultUrl, usuallyBooks } from "./page-text";
import { buildPlan, duckDuckGoUrl, socialQuery } from "./plan";

const SITE_LEAD = {
  companyName: "Brasserie Lamia",
  website: "http://brasserie-lamia.ma/",
  domain: "brasserie-lamia.ma",
  socialLinks: [],
  city: "Casablanca",
};

describe("buildPlan", () => {
  it("opens the site, follows its links, reads the contact paths, then searches the networks once", () => {
    const steps = buildPlan(SITE_LEAD);
    expect(steps.map((step) => step.action)).toEqual(["open_home", "follow_links", "contact_paths", "search_social", "summarize"]);
    expect(steps[0]).toMatchObject({ url: expect.stringContaining("brasserie-lamia.ma") });
  });

  it("opens the home page over https first, http kept only as the fallback", () => {
    const [home] = buildPlan({ ...SITE_LEAD, website: "http://www.brasserie-lamia.ma/" });
    expect(home).toEqual({ phase: "site", action: "open_home", url: "https://www.brasserie-lamia.ma/", fallbackUrl: "http://www.brasserie-lamia.ma/" });
  });

  it("goes to the stored social page instead of searching", () => {
    const steps = buildPlan({ ...SITE_LEAD, socialLinks: [{ kind: "instagram", url: "https://instagram.com/brasserielamia/" }] });
    expect(steps.find((step) => step.phase === "social")).toEqual({ phase: "social", action: "open_social", url: "https://www.instagram.com/brasserielamia" });
  });

  it("skips the site steps for a lead without its own site", () => {
    const steps = buildPlan({ ...SITE_LEAD, website: null, domain: null });
    expect(steps.map((step) => step.phase)).toEqual(["contact", "social", "bilan"]);
  });

  it("treats a social page stored as the website as no site", () => {
    const steps = buildPlan({ ...SITE_LEAD, website: "https://www.facebook.com/lamia", domain: "facebook.com" });
    expect(steps.some((step) => step.phase === "site")).toBe(false);
  });

  it("builds the one search query itself, on DuckDuckGo's html page", () => {
    const query = socialQuery({ companyName: 'Dar "Zitoun"', city: "Casablanca" });
    expect(query).toBe("Dar Zitoun Casablanca facebook OR instagram");
    expect(duckDuckGoUrl(query)).toBe("https://html.duckduckgo.com/html/?q=Dar%20Zitoun%20Casablanca%20facebook%20OR%20instagram");
  });
});

describe("createAllowList", () => {
  it("allows the lead's domain and its www twin, not its other subdomains", () => {
    const allow = createAllowList({ website: "https://brasserie-lamia.ma" });
    expect(allow.allows("https://brasserie-lamia.ma/reservation")).toBe(true);
    expect(allow.allows("http://www.brasserie-lamia.ma/")).toBe(true);
    expect(allow.allows("https://shop.brasserie-lamia.ma/")).toBe(false);
    expect(allow.allows("https://brasserie-lamia.ma.evil.com/")).toBe(false);
  });

  it("allows the lead's own host over both protocols, for the https try and its http fallback", () => {
    const allow = createAllowList({ website: "http://www.brasserie-lamia.ma/" });
    expect(allow.allows("https://www.brasserie-lamia.ma/")).toBe(true);
    expect(allow.allows("http://www.brasserie-lamia.ma/")).toBe(true);
    expect(allow.allows("ftp://www.brasserie-lamia.ma/")).toBe(false);
  });

  it("refuses what a redirect lands on outside the list", () => {
    const allow = createAllowList({ website: "https://brasserie-lamia.ma" });
    expect(allow.allows("https://booking-partner.com/lamia")).toBe(false);
  });

  it("never allows a Google page, credentials, odd ports or other schemes", () => {
    const allow = createAllowList({ website: "https://brasserie-lamia.ma" });
    expect(allow.allows("https://www.google.com/maps/place/lamia")).toBe(false);
    expect(allow.allows("https://user:pass@brasserie-lamia.ma/")).toBe(false);
    expect(allow.allows("https://brasserie-lamia.ma:8443/")).toBe(false);
    expect(allow.allows("javascript:alert(1)")).toBe(false);
    expect(isGoogleHost("maps.google.co.ma")).toBe(true);
  });

  it("opens DuckDuckGo's results page only once the search step asks for it", () => {
    const allow = createAllowList({ website: null });
    const url = duckDuckGoUrl("lamia facebook");
    expect(allow.allows(url)).toBe(false);
    allow.openSearch();
    expect(allow.allows(url)).toBe(true);
    expect(allow.allows("https://duckduckgo.com/?q=lamia")).toBe(false);
  });

  it("allows one social page, its mobile host and sub-pages, and refuses a second page", () => {
    const allow = createAllowList({ website: null });
    expect(allow.chooseSocial("https://facebook.com/brasserielamia")).toBe(true);
    expect(allow.allows("https://m.facebook.com/brasserielamia/photos")).toBe(true);
    expect(allow.allows("https://www.facebook.com/someoneelse")).toBe(false);
    expect(allow.chooseSocial("https://www.instagram.com/someoneelse")).toBe(false);
  });

  it("refuses a network's home, search or login page as the social page", () => {
    expect(socialPageOf("https://www.facebook.com/")).toBeNull();
    expect(socialPageOf("https://www.instagram.com/explore/tags/casa")).toBeNull();
    expect(socialPageOf("https://www.facebook.com/login")).toBeNull();
    expect(socialPageOf("https://www.facebook.com/login/identify")).toBeNull();
    expect(socialPageOf("https://www.facebook.com/watch")).toBeNull();
  });

  it("allows the site's own m. host, while other subdomains stay refused", () => {
    const allow = createAllowList({ website: "https://m.example.ma/" });
    expect(allow.allows("https://m.example.ma/")).toBe(true);
    expect(allow.allows("https://example.ma/contact")).toBe(true);
    expect(allow.allows("https://www.example.ma/")).toBe(true);
    expect(allow.allows("https://shop.example.ma/")).toBe(false);
  });

  it("matches blocked routes by whole segment, so a profile named like one is kept", () => {
    expect(socialPageOf("https://www.facebook.com/watchmaker")).toEqual({ url: "https://www.facebook.com/watchmaker", network: "facebook" });
    expect(socialPageOf("https://www.instagram.com/searchlight.ma/")).not.toBeNull();
  });

  it("refuses login and utility routes written with .php, and Instagram's accounts pages", () => {
    for (const url of [
      "https://www.facebook.com/login.php",
      "https://www.facebook.com/login.php?next=https%3A%2F%2Fwww.facebook.com%2Fdarzitoun",
      "https://www.facebook.com/l.php?u=https%3A%2F%2Fexample.ma",
      "https://www.facebook.com/sharer.php?u=x",
      "https://www.facebook.com/dialog/feed",
      "https://www.instagram.com/accounts/login/",
    ]) {
      expect(socialPageOf(url)).toBeNull();
    }
    expect(socialPageOf("https://www.facebook.com/profile.php?id=123")?.url).toBe("https://www.facebook.com/profile.php?id=123");
    expect(socialPageOf("https://www.facebook.com/watchmaker")).not.toBeNull();
  });

  it("keeps a Facebook profile id, and only it, and tells two ids apart", () => {
    expect(socialPageOf("https://m.facebook.com/profile.php?id=123456&ref=xyz")?.url).toBe("https://www.facebook.com/profile.php?id=123456");
    expect(socialPageOf("https://www.facebook.com/profile.php")).toBeNull();
    const allow = createAllowList({ website: null });
    expect(allow.chooseSocial("https://www.facebook.com/profile.php?id=1")).toBe(true);
    expect(allow.allows("https://www.facebook.com/profile.php?id=1")).toBe(true);
    expect(allow.allows("https://www.facebook.com/profile.php?id=2")).toBe(false);
    expect(allow.chooseSocial("https://www.facebook.com/profile.php?id=2")).toBe(false);
  });
});

describe("pause detection", () => {
  it("maps every page state but ok to the pause of the same name", () => {
    expect(pauseFor("ok")).toBeNull();
    for (const state of PAGE_STATES.filter((value) => value !== "ok")) expect(pauseFor(state)).toBe(state);
  });

  it("reads a 4xx or 5xx answer as a finding, not a pause", () => {
    expect(isHttpError(404)).toBe(true);
    expect(isHttpError(503)).toBe(true);
    expect(isHttpError(200)).toBe(false);
    expect(isHttpError(null)).toBe(false);
  });
});

describe("scoreFindings", () => {
  const slow = { id: "s1", kind: "website_slow" as const, params: { lcpMs: 6800, source: "psi" }, points: 20 };

  it("adds a new kind as a signal and raises the need score", () => {
    const scored = scoreFindings([slow], [{ key: "booking_broken" }], ["website_broken", "website_slow"]);
    expect(scored.added).toMatchObject([{ kind: "website_broken", key: "booking_broken" }]);
    expect(scored.needAfter).toBeGreaterThan(20);
  });

  it("counts a kind the lead already has once: «déjà compté»", () => {
    const broken = { id: "s2", kind: "website_broken" as const, params: { reason: "http", status: 500 }, points: 35 };
    const scored = scoreFindings([broken], [{ key: "link_broken" }], ["website_broken"]);
    expect(scored.added).toEqual([]);
    expect(scored.counted.has("website_broken")).toBe(true);
    expect(findingDisplay("link_broken", scored, { website_broken: 35 })).toEqual({ points: 0, counted: true });
  });

  it("keeps evidence-only findings out of the score", () => {
    const scored = scoreFindings([], [{ key: "phone_only" }, { key: "social_active" }], ["website_missing"]);
    expect(scored.added).toEqual([]);
    expect(scored.needAfter).toBe(0);
  });

  it("never lets the need score pass 60", () => {
    const scored = scoreFindings(
      [{ id: "m", kind: "website_missing", params: {} }],
      [{ key: "no_https" }, { key: "whatsapp_only" }, { key: "booking_broken" }],
      ["website_missing", "website_broken", "website_no_https", "social_only"],
    );
    expect(scored.needAfter).toBeLessThanOrEqual(60);
  });
});

describe("page text", () => {
  it("cuts a quote around the match from the page itself", () => {
    const text = `Bienvenue. ${"x ".repeat(100)}Réservations par téléphone au 0522 00 00 00. ${"y ".repeat(100)}`;
    expect(snippetAround(text, /téléphone/)).toContain("Réservations par téléphone");
    expect(snippetAround(text, /introuvable/)).toBeNull();
  });

  it("reads contact paths from the links", () => {
    const paths = contactPathsOf([
      { href: "https://wa.me/212600000000", text: "WhatsApp" },
      { href: "https://brasserie-lamia.ma/menu", text: "Carte" },
    ]);
    expect(paths).toMatchObject({ whatsapp: true, phone: false, email: false });
  });

  it("counts Telegram and Messenger as social, never as WhatsApp", () => {
    expect(contactPathsOf([{ href: "https://t.me/lamia", text: "Telegram" }])).toMatchObject({ whatsapp: false, social: true });
    expect(contactPathsOf([{ href: "https://m.me/lamia", text: "Messenger" }])).toMatchObject({ whatsapp: false, social: true });
    expect(contactPathsOf([{ href: "https://api.whatsapp.com/send?phone=212600000000", text: "" }])).toMatchObject({ whatsapp: true });
  });

  it("unwraps DuckDuckGo result links and keeps the first social page", () => {
    const wrapped = `https://duckduckgo.com/l/?uddg=${encodeURIComponent("https://www.instagram.com/darzitoun/")}`;
    expect(unwrapResultUrl(wrapped)).toBe("https://www.instagram.com/darzitoun/");
    expect(firstSocialResult([{ href: "https://example.com", text: "" }, { href: wrapped, text: "" }])).toBe("https://www.instagram.com/darzitoun");
  });

  it("skips a login result and keeps the real profile after it", () => {
    const login = `https://duckduckgo.com/l/?uddg=${encodeURIComponent("https://www.facebook.com/login.php?next=https://www.facebook.com/darzitoun")}`;
    const profile = `https://duckduckgo.com/l/?uddg=${encodeURIComponent("https://www.facebook.com/darzitoun")}`;
    expect(firstSocialResult([{ href: login, text: "" }, { href: profile, text: "" }])).toBe("https://www.facebook.com/darzitoun");
  });

  it("knows which businesses usually take bookings", () => {
    expect(usuallyBooks("restaurant")).toBe(true);
    expect(usuallyBooks("hardware_store")).toBe(false);
    expect(usuallyBooks(null)).toBe(false);
  });
});
