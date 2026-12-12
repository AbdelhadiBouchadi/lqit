import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

// src/env.ts validates every server secret on import; the proxy only reads NODE_ENV
vi.mock("@/env", () => ({ env: { NODE_ENV: "production" } }));

const { buildCsp, config, isProtectedPath, PROTECTED_PREFIXES, TRIGGER_REALTIME_ORIGIN } = await import("./proxy");

const directives = (csp: string) =>
  new Map(
    csp.split("; ").map((directive) => {
      const [name, ...values] = directive.split(" ");
      return [name, values] as const;
    }),
  );

describe("buildCsp", () => {
  const nonce = "bm9uY2UtdmFsdWU=";

  it("allows scripts by nonce only, never inline", () => {
    for (const isDev of [true, false]) {
      const scriptSrc = directives(buildCsp(nonce, isDev)).get("script-src");
      expect(scriptSrc).toEqual(expect.arrayContaining(["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]));
      expect(scriptSrc).not.toContain("'unsafe-inline'");
    }
  });

  it("adds unsafe-eval in dev and upgrade-insecure-requests in production, never both", () => {
    const dev = directives(buildCsp(nonce, true));
    const prod = directives(buildCsp(nonce, false));

    expect(dev.get("script-src")).toContain("'unsafe-eval'");
    expect(dev.has("upgrade-insecure-requests")).toBe(false);

    expect(prod.get("script-src")).not.toContain("'unsafe-eval'");
    expect(prod.has("upgrade-insecure-requests")).toBe(true);
  });

  it("locks framing, plugins, base and form targets", () => {
    const csp = directives(buildCsp(nonce, false));
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
  });

  it("lets the browser reach trigger.dev realtime and nothing else off-site", () => {
    expect(TRIGGER_REALTIME_ORIGIN).toBe("https://api.trigger.dev");
    for (const isDev of [true, false]) {
      expect(directives(buildCsp(nonce, isDev)).get("connect-src")).toEqual(["'self'", "https://api.trigger.dev"]);
    }
  });

  it("frames the Browserbase live view and no other site", () => {
    for (const isDev of [true, false]) {
      expect(directives(buildCsp(nonce, isDev)).get("frame-src")).toEqual(["https://www.browserbase.com"]);
    }
  });
});

describe("isProtectedPath", () => {
  it.each(PROTECTED_PREFIXES.flatMap((prefix) => [prefix, `${prefix}/abc`]))("protects %s", (pathname) => {
    expect(isProtectedPath(pathname)).toBe(true);
  });

  it.each(["/", "/connexion", "/inscription", "/recherchesx", "/leadsboard", "/api/trpc/health.check"])(
    "leaves %s alone",
    (pathname) => {
      expect(isProtectedPath(pathname)).toBe(false);
    },
  );
});

describe("proxy matcher", () => {
  const matches = (url: string, headers?: Record<string, string>) =>
    unstable_doesMiddlewareMatch({ config, url, headers });

  it.each(["/", "/connexion", "/inscription", "/recherches", "/leads/abc"])("runs on the page %s", (url) => {
    expect(matches(url)).toBe(true);
  });

  it.each([
    "/api/auth/get-session",
    "/api/trpc/health.check",
    "/_next/static/chunks/main.js",
    "/_next/image?url=%2Ficons%2Ficon-192.png&w=64&q=75",
    "/favicon.ico",
    "/icon.svg",
    "/apple-icon.png",
    "/manifest.webmanifest",
    "/opengraph-image.png",
    "/icons/icon-192.png",
  ])("skips the asset or API route %s", (url) => {
    expect(matches(url)).toBe(false);
  });

  it("skips prefetches", () => {
    expect(matches("/recherches", { "next-router-prefetch": "1" })).toBe(false);
    expect(matches("/recherches", { purpose: "prefetch" })).toBe(false);
  });
});
