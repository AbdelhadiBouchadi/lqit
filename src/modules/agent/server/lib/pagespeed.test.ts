import { describe, expect, it, vi } from "vitest";

import { createPsiClient, mapWithConcurrency, parsePsiLcp, psiUrl } from "./pagespeed";

describe("parsePsiLcp", () => {
  it("reads the lab value first", () => {
    const json = {
      lighthouseResult: { audits: { "largest-contentful-paint": { numericValue: 4321.6 } } },
      loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2000 } } },
    };
    expect(parsePsiLcp(json)).toBe(4322);
  });

  it("falls back to field data", () => {
    expect(parsePsiLcp({ loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2500 } } } })).toBe(2500);
  });

  it("returns null for an answer it can't read", () => {
    expect(parsePsiLcp({})).toBeNull();
    expect(parsePsiLcp("nope")).toBeNull();
    expect(parsePsiLcp({ lighthouseResult: { audits: { "largest-contentful-paint": { numericValue: -1 } } } })).toBeNull();
  });
});

describe("psiUrl", () => {
  it("asks for mobile performance only and sends the key only when there is one", () => {
    const url = new URL(psiUrl("https://a.ma/"));
    expect(url.searchParams.get("strategy")).toBe("mobile");
    expect(url.searchParams.get("category")).toBe("performance");
    expect(url.searchParams.has("key")).toBe(false);
    expect(new URL(psiUrl("https://a.ma/", "k")).searchParams.get("key")).toBe("k");
  });
});

describe("createPsiClient", () => {
  it("returns the LCP on success", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ lighthouseResult: { audits: { "largest-contentful-paint": { numericValue: 5000 } } } }) }));
    await expect(createPsiClient(fetchImpl)("https://a.ma/")).resolves.toBe(5000);
  });

  it("returns null on a 429 or a network error, so the caller uses its own timing", async () => {
    await expect(createPsiClient(async () => ({ ok: false, json: async () => ({}) }))("https://a.ma/")).resolves.toBeNull();
    await expect(
      createPsiClient(async () => {
        throw new Error("offline");
      })("https://a.ma/"),
    ).resolves.toBeNull();
  });
});

describe("mapWithConcurrency", () => {
  it("keeps the input order and never runs more than the limit at once", async () => {
    let inFlight = 0;
    let peak = 0;
    const result = await mapWithConcurrency([5, 1, 3, 2, 4], 2, async (value) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, value));
      inFlight -= 1;
      return value * 10;
    });
    expect(result).toEqual([50, 10, 30, 20, 40]);
    expect(peak).toBe(2);
  });
});
