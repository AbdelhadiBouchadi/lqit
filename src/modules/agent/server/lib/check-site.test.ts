import { describe, expect, it, vi } from "vitest";

import { checkSite, type PageFetcher } from "./check-site";
import type { FetchPageResult } from "./fetch-page";

const TEXT = "Café Atlas, Maârif. Petit-déjeuner, déjeuner et pâtisseries maison. Ouvert tous les jours de 7 h à 23 h. Réservations par téléphone.";
const page = (url: string, text = TEXT): FetchPageResult => ({ ok: true, url, html: `<p>${text}</p>`, text });
const fail = (reason: "unreachable" | "timeout" | "httpError", status?: number): FetchPageResult => ({ ok: false, reason, status });
const clock = () => {
  let t = 0;
  return () => (t += 500);
};

describe("checkSite", () => {
  it("tries https first, even for an http listing", async () => {
    const fetchPage = vi.fn<PageFetcher>(async (url) => page(url));
    const { check, home } = await checkSite("http://a.ma/", { fetchPage, probeLcp: async () => 1200, now: clock() });
    expect(fetchPage).toHaveBeenCalledWith("https://a.ma/");
    expect(check).toMatchObject({ ok: true, https: true, lcpMs: 1200, lcpSource: "pagespeed" });
    expect(home?.text).toBe(TEXT);
  });

  it("falls back to http when https doesn't answer, and marks it", async () => {
    const fetchPage = vi.fn<PageFetcher>(async (url) => (url.startsWith("https:") ? fail("unreachable") : page(url)));
    const { check } = await checkSite("https://a.ma/", { fetchPage, probeLcp: async () => null, now: clock() });
    expect(check.https).toBe(false);
    expect(check.ok).toBe(true);
  });

  it("an http error is not retried over http, and keeps its status", async () => {
    const fetchPage = vi.fn<PageFetcher>(async () => fail("httpError", 500));
    const { check, home } = await checkSite("https://a.ma/", { fetchPage, probeLcp: async () => 1, now: clock() });
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(check).toMatchObject({ ok: false, failure: "httpError", status: 500 });
    expect(home).toBeNull();
  });

  it("a parked page fails without a PageSpeed call", async () => {
    const probeLcp = vi.fn(async () => 1);
    const { check } = await checkSite("https://a.ma/", { fetchPage: async (url) => page(url, "Ce domaine est à vendre"), probeLcp, now: clock() });
    expect(check.failure).toBe("parked");
    expect(probeLcp).not.toHaveBeenCalled();
  });

  it("uses its own timing when PageSpeed has no answer", async () => {
    const { check } = await checkSite("https://a.ma/", { fetchPage: async (url) => page(url), probeLcp: async () => null, now: clock() });
    expect(check).toMatchObject({ lcpMs: 500, lcpSource: "fetch" });
  });

  it("a redirect to http loses https", async () => {
    const { check } = await checkSite("https://a.ma/", { fetchPage: async () => page("http://a.ma/"), probeLcp: async () => null, now: clock() });
    expect(check.https).toBe(false);
  });
});
