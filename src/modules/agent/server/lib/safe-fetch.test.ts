import { describe, expect, it, vi } from "vitest";

import {
  BlockedAddressError,
  checkUrl,
  createGuardedLookup,
  createSafeFetch,
  type FetchLike,
  SAFE_FETCH_MAX_REDIRECTS,
} from "./safe-fetch";

const OPTIONS = { userAgent: "Lqit/1.0 (+http://localhost:3000)", accept: "html" } as const;

const streamOf = (text: string, chunkSize = text.length || 1) => {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunkSize) controller.enqueue(bytes.slice(i, i + chunkSize));
      controller.close();
    },
  });
};

const respond = (status: number, headers: Record<string, string> = {}, body = "") => ({
  status,
  headers: new Headers(headers),
  body: streamOf(body),
});

const html = (body: string) => respond(200, { "content-type": "text/html; charset=utf-8" }, body);
const redirect = (location: string) => respond(302, { location });

describe("checkUrl", () => {
  it.each(["https://atlas-emballage.ma", "http://www.atlas-emballage.ma:80/produits", "https://41.248.12.7/"])(
    "accepts %s",
    (raw) => {
      expect(checkUrl(raw)).not.toBeNull();
    },
  );

  it.each([
    "ftp://atlas-emballage.ma",
    "javascript:alert(1)",
    "https://user:pass@atlas-emballage.ma",
    "https://atlas-emballage.ma:8080",
    "http://localhost:3000",
    "http://localhost.",
    "http://app.localhost",
    "http://printer.local",
    "http://db.internal",
    "http://router.home.arpa",
    "http://intranet",
    "http://127.0.0.1",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "not a url",
  ])("refuses %s", (raw) => {
    expect(checkUrl(raw)).toBeNull();
  });

  it("resolves a relative location against the current url", () => {
    expect(checkUrl("/a-propos", "https://atlas-emballage.ma/")?.href).toBe("https://atlas-emballage.ma/a-propos");
  });
});

describe("createGuardedLookup", () => {
  const run = (addresses: { address: string; family: number }[], all: boolean) =>
    new Promise<unknown[]>((resolve) => {
      const lookup = createGuardedLookup(async () => addresses);
      lookup("atlas-emballage.ma", { all }, (...args: unknown[]) => resolve(args));
    });

  it("hands a public address to the socket", async () => {
    const [error, address, family] = await run([{ address: "41.248.12.7", family: 4 }], false);
    expect(error).toBeNull();
    expect(address).toBe("41.248.12.7");
    expect(family).toBe(4);
  });

  it("hands every address when node asks for all", async () => {
    const addresses = [
      { address: "41.248.12.7", family: 4 },
      { address: "2a00:1450:4007:80e::200e", family: 6 },
    ];
    const [error, result] = await run(addresses, true);
    expect(error).toBeNull();
    expect(result).toEqual(addresses);
  });

  it("refuses when any address is private (dns rebinding)", async () => {
    const [error] = await run(
      [
        { address: "41.248.12.7", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ],
      true,
    );
    expect(error).toBeInstanceOf(BlockedAddressError);
  });

  it("refuses the metadata address", async () => {
    const [error] = await run([{ address: "169.254.169.254", family: 4 }], false);
    expect(error).toBeInstanceOf(BlockedAddressError);
  });
});

describe("safeFetch", () => {
  it("returns the page", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => html("<h1>Atlas Emballage</h1>"));
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma", OPTIONS);
    expect(result).toEqual({ ok: true, url: "https://atlas-emballage.ma/", status: 200, body: "<h1>Atlas Emballage</h1>" });
    const [, init] = fetchImpl.mock.calls[0] ?? [];
    expect(init?.method).toBe("GET");
    expect(init?.redirect).toBe("manual");
    expect(init?.headers).not.toHaveProperty("cookie");
    expect(init?.headers).not.toHaveProperty("authorization");
  });

  it("refuses a blocked url before any request", async () => {
    const fetchImpl = vi.fn<FetchLike>();
    const result = await createSafeFetch(fetchImpl)("http://127.0.0.1", OPTIONS);
    expect(result).toEqual({ ok: false, reason: "blocked" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("follows a redirect to another public host", async () => {
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(redirect("https://www.atlas-emballage.ma/"))
      .mockResolvedValueOnce(html("ok"));
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma", OPTIONS);
    expect(result).toMatchObject({ ok: true, url: "https://www.atlas-emballage.ma/" });
  });

  it("re-checks every redirect hop", async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValueOnce(redirect("http://169.254.169.254/latest/meta-data/"));
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma", OPTIONS);
    expect(result).toEqual({ ok: false, reason: "blocked" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("asks allowUrl before the first request and before each hop", async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValueOnce(redirect("/prive"));
    const allowUrl = vi.fn(async (url: URL) => url.pathname !== "/prive");
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma/a-propos", { ...OPTIONS, allowUrl });
    expect(result).toEqual({ ok: false, reason: "robotsBlocked" });
    expect(allowUrl.mock.calls.map(([url]) => url.pathname)).toEqual(["/a-propos", "/prive"]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("stops after the redirect limit", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => redirect("/encore"));
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma", OPTIONS);
    expect(result).toEqual({ ok: false, reason: "unreachable" });
    expect(fetchImpl).toHaveBeenCalledTimes(SAFE_FETCH_MAX_REDIRECTS + 1);
  });

  it("cuts the body at the byte cap, whatever content-length says", async () => {
    const body = "é".repeat(600);
    const fetchImpl = vi.fn<FetchLike>(async () =>
      respond(200, { "content-type": "text/html", "content-length": "10" }, body),
    );
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma", { ...OPTIONS, maxBytes: 1000 });
    expect(result).toEqual({ ok: false, reason: "tooLarge" });
  });

  it("refuses a non-html page", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => respond(200, { "content-type": "application/pdf" }, "%PDF"));
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma/catalogue", OPTIONS);
    expect(result).toEqual({ ok: false, reason: "notHtml" });
  });

  it("accepts text/plain for robots.txt", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => respond(200, { "content-type": "text/plain" }, "User-agent: *"));
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma/robots.txt", {
      ...OPTIONS,
      accept: "text",
    });
    expect(result).toMatchObject({ ok: true, body: "User-agent: *" });
  });

  it("reports an http error with its status", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => respond(404, { "content-type": "text/html" }));
    const result = await createSafeFetch(fetchImpl)("https://atlas-emballage.ma/x", OPTIONS);
    expect(result).toEqual({ ok: false, reason: "httpError", status: 404 });
  });

  it("maps a lookup refusal to blocked", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => {
      throw new TypeError("fetch failed", { cause: new BlockedAddressError("evil.example.ma") });
    });
    const result = await createSafeFetch(fetchImpl)("https://evil.example.ma", OPTIONS);
    expect(result).toEqual({ ok: false, reason: "blocked" });
  });

  it("maps a network failure to unreachable", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => {
      throw new TypeError("fetch failed", { cause: Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }) });
    });
    const result = await createSafeFetch(fetchImpl)("https://nexiste-pas.ma", OPTIONS);
    expect(result).toEqual({ ok: false, reason: "unreachable" });
  });

  it("times out", async () => {
    const fetchImpl: FetchLike = (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      });
    const result = await createSafeFetch(fetchImpl)("https://lent.ma", { ...OPTIONS, timeoutMs: 20 });
    expect(result).toEqual({ ok: false, reason: "timeout" });
  });
});
