import { describe, expect, it, vi } from "vitest";

import { createSafeFetch, type FetchLike, type SafeFetchResult } from "./safe-fetch";

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));

const { createPageFetcher, robotsAccessFrom } = await import("./fetch-page");

const respond = (status: number, headers: Record<string, string> = {}, body = "") => ({
  status,
  headers: new Headers(headers),
  body: new Response(body).body,
});

const SITE = "https://atlas-emballage.ma";

// a stub web: path -> response factory; anything else is a 404
const stubWeb = (routes: Record<string, () => ReturnType<typeof respond>>) =>
  vi.fn<FetchLike>(async (url) => (routes[url] ?? (() => respond(404)))());

const fetcherOver = (fetchImpl: FetchLike) => createPageFetcher(createSafeFetch(fetchImpl));

describe("createPageFetcher", () => {
  it("checks robots.txt on every redirect hop and never requests a disallowed page", async () => {
    const fetchImpl = stubWeb({
      [`${SITE}/robots.txt`]: () => respond(200, { "content-type": "text/plain" }, "User-agent: *\nDisallow: /prive"),
      [`${SITE}/a-propos`]: () => respond(302, { location: "/prive" }),
      [`${SITE}/prive`]: () => respond(200, { "content-type": "text/html" }, "<p>secret</p>"),
    });
    const result = await fetcherOver(fetchImpl)(`${SITE}/a-propos`);
    expect(result).toEqual({ ok: false, reason: "robotsBlocked" });
    expect(fetchImpl.mock.calls.map(([url]) => url)).not.toContain(`${SITE}/prive`);
  });

  it("reads robots.txt once per origin", async () => {
    const fetchImpl = stubWeb({
      [`${SITE}/robots.txt`]: () => respond(200, { "content-type": "text/plain" }, "User-agent: *\nDisallow:"),
      [`${SITE}/`]: () => respond(200, { "content-type": "text/html" }, "<p>Atlas Emballage</p>"),
      [`${SITE}/produits`]: () => respond(200, { "content-type": "text/html" }, "<p>Gobelets</p>"),
    });
    const fetchPage = fetcherOver(fetchImpl);
    expect(await fetchPage(`${SITE}/`)).toMatchObject({ ok: true, text: "Atlas Emballage" });
    expect(await fetchPage(`${SITE}/produits`)).toMatchObject({ ok: true, text: "Gobelets" });
    expect(fetchImpl.mock.calls.filter(([url]) => url.endsWith("/robots.txt"))).toHaveLength(1);
  });

  it("refuses the whole origin when robots.txt answers a server error", async () => {
    const fetchImpl = stubWeb({
      [`${SITE}/robots.txt`]: () => respond(503),
      [`${SITE}/`]: () => respond(200, { "content-type": "text/html" }, "<p>Atlas</p>"),
    });
    expect(await fetcherOver(fetchImpl)(`${SITE}/`)).toEqual({ ok: false, reason: "robotsBlocked" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reads the site when robots.txt is missing or is the spa's html page", async () => {
    for (const robots of [() => respond(404), () => respond(200, { "content-type": "text/html" }, "<html></html>")]) {
      const fetchImpl = stubWeb({
        [`${SITE}/robots.txt`]: robots,
        [`${SITE}/`]: () => respond(200, { "content-type": "text/html" }, "<p>Atlas</p>"),
      });
      expect(await fetcherOver(fetchImpl)(`${SITE}/`)).toMatchObject({ ok: true });
    }
  });
});

describe("robotsAccessFrom", () => {
  const failure = (reason: Exclude<SafeFetchResult, { ok: true }>["reason"], status?: number): SafeFetchResult => ({
    ok: false,
    reason,
    status,
  });

  it("uses the rules of a robots.txt that answered", () => {
    expect(robotsAccessFrom({ ok: true, url: `${SITE}/robots.txt`, status: 200, body: "User-agent: *" })).toEqual({
      kind: "rules",
      robotsTxt: "User-agent: *",
    });
  });

  it.each([
    ["a 4xx", failure("httpError", 404)],
    ["an html answer", failure("notHtml")],
    ["a file over the cap", failure("tooLarge")],
  ])("reads no rules from %s", (_label, result) => {
    expect(robotsAccessFrom(result)).toEqual({ kind: "rules", robotsTxt: "" });
  });

  it.each([
    ["a 5xx", failure("httpError", 500)],
    ["a timeout", failure("timeout")],
    ["an unreachable host", failure("unreachable")],
  ])("disallows the origin after %s", (_label, result) => {
    expect(robotsAccessFrom(result)).toEqual({ kind: "disallowAll" });
  });

  it("keeps a blocked address blocked", () => {
    expect(robotsAccessFrom(failure("blocked"))).toEqual({ kind: "blocked" });
  });
});
