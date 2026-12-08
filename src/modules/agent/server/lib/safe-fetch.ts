import "server-only";

import { promises as dns } from "node:dns";
import { isIP, type LookupFunction } from "node:net";

import { Agent, fetch as undiciFetch } from "undici";

import { isPublicIp } from "./is-public-ip";

export const SAFE_FETCH_TIMEOUT_MS = 15_000;
export const SAFE_FETCH_MAX_BYTES = 1024 * 1024;
export const SAFE_FETCH_MAX_REDIRECTS = 3;

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa"];
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const CONTENT_TYPES = {
  html: ["text/html", "application/xhtml+xml"],
  text: ["text/plain"],
} as const;

export type SafeFetchFailure =
  | "blocked"
  | "timeout"
  | "tooLarge"
  | "notHtml"
  | "httpError"
  | "unreachable"
  | "robotsBlocked";

export type SafeFetchResult =
  | { ok: true; url: string; status: number; body: string }
  | { ok: false; reason: SafeFetchFailure; status?: number };

export interface SafeFetchOptions {
  userAgent: string;
  // robots.txt is text/plain, every page html
  accept: keyof typeof CONTENT_TYPES;
  timeoutMs?: number;
  maxBytes?: number;
  // asked before the first request and every redirect hop, so a redirect can't land on a disallowed page
  allowUrl?: (url: URL) => Promise<boolean>;
}

export class BlockedAddressError extends Error {
  constructor(hostname: string) {
    super(`refused to connect to ${hostname}`);
    this.name = "BlockedAddressError";
  }
}

// the subset of a fetch Response we read, so tests can hand in plain objects
interface FetchedResponse {
  status: number;
  headers: { get(name: string): string | null };
  body: ReadableStream<Uint8Array> | null;
}

export type FetchLike = (
  url: string,
  init: { signal: AbortSignal; headers: Record<string, string>; redirect: "manual"; method: "GET" },
) => Promise<FetchedResponse>;

const stripBrackets = (hostname: string) => hostname.replace(/^\[|\]$/g, "");

// fast checks before any socket opens; the connect-time lookup below is the one that counts
export const checkUrl = (raw: string, base?: string): URL | null => {
  let url: URL;
  try {
    url = base ? new URL(raw, base) : new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port !== "" && url.port !== "80" && url.port !== "443") return null;

  const hostname = stripBrackets(url.hostname).replace(/\.$/, "").toLowerCase();
  // node skips the lookup for ip literals, so they are checked here instead
  if (isIP(hostname)) return isPublicIp(hostname) ? url : null;
  if (hostname === "localhost" || !hostname.includes(".")) return null;
  if (BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) return null;
  return url;
};

type Resolve = (hostname: string) => Promise<{ address: string; family: number }[]>;

const resolveAll: Resolve = (hostname) => dns.lookup(hostname, { all: true, verbatim: true });

// runs when the socket connects, so a name can't resolve public for a check and private for the fetch
export const createGuardedLookup = (resolve: Resolve = resolveAll): LookupFunction =>
  ((hostname: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) => {
    resolve(hostname).then(
      (addresses) => {
        if (addresses.length === 0 || addresses.some(({ address }) => !isPublicIp(address))) {
          callback(new BlockedAddressError(hostname));
          return;
        }
        const [first] = addresses;
        if (options.all) callback(null, addresses);
        else callback(null, first?.address, first?.family);
      },
      (error: unknown) => callback(error),
    );
  }) as LookupFunction;

let sharedAgent: Agent | undefined;

const defaultFetch: FetchLike = (url, init) => {
  sharedAgent ??= new Agent({
    connect: { lookup: createGuardedLookup() },
    headersTimeout: SAFE_FETCH_TIMEOUT_MS,
    bodyTimeout: SAFE_FETCH_TIMEOUT_MS,
  });
  return undiciFetch(url, { ...init, dispatcher: sharedAgent }) as Promise<FetchedResponse>;
};

const causes = (error: unknown): unknown[] => {
  const chain: unknown[] = [];
  let current: unknown = error;
  while (current && chain.length < 5) {
    chain.push(current);
    current = typeof current === "object" && "cause" in current ? current.cause : undefined;
  }
  return chain;
};

const classifyError = (error: unknown): SafeFetchFailure => {
  const chain = causes(error);
  if (chain.some((item) => item instanceof BlockedAddressError)) return "blocked";
  const isTimeout = chain.some(
    (item) =>
      item instanceof Error &&
      (item.name === "TimeoutError" ||
        item.name === "AbortError" ||
        ("code" in item && typeof item.code === "string" && item.code.endsWith("_TIMEOUT"))),
  );
  return isTimeout ? "timeout" : "unreachable";
};

const charsetOf = (contentType: string): string => {
  const match = /charset=["']?([\w-]+)/i.exec(contentType);
  return match?.[1]?.toLowerCase() ?? "utf-8";
};

const decoderFor = (contentType: string) => {
  try {
    return new TextDecoder(charsetOf(contentType));
  } catch {
    return new TextDecoder("utf-8");
  }
};

// counts bytes as they arrive: content-length can lie or be missing
const readCapped = async (
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  contentType: string,
): Promise<string | null> => {
  if (!body) return "";
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return decoderFor(contentType).decode(bytes);
};

const discard = async (response: FetchedResponse) => {
  try {
    await response.body?.cancel();
  } catch {
    // the socket is going away anyway
  }
};

export const createSafeFetch =
  (fetchImpl: FetchLike = defaultFetch) =>
  async (rawUrl: string, options: SafeFetchOptions): Promise<SafeFetchResult> => {
    const { userAgent, accept, allowUrl, timeoutMs = SAFE_FETCH_TIMEOUT_MS, maxBytes = SAFE_FETCH_MAX_BYTES } = options;
    const signal = AbortSignal.timeout(timeoutMs);
    const headers = {
      "user-agent": userAgent,
      accept: accept === "html" ? "text/html,application/xhtml+xml;q=0.9" : "text/plain",
      "accept-language": "fr,en;q=0.8",
    };

    let url = checkUrl(rawUrl);
    if (!url) return { ok: false, reason: "blocked" };

    try {
      for (let hop = 0; ; hop++) {
        if (allowUrl && !(await allowUrl(url))) return { ok: false, reason: "robotsBlocked" };
        const response = await fetchImpl(url.href, { signal, headers, redirect: "manual", method: "GET" });

        if (REDIRECT_STATUSES.has(response.status)) {
          await discard(response);
          const location = response.headers.get("location");
          if (!location || hop >= SAFE_FETCH_MAX_REDIRECTS) return { ok: false, reason: "unreachable" };
          const next = checkUrl(location, url.href);
          if (!next) return { ok: false, reason: "blocked" };
          url = next;
          continue;
        }

        if (response.status >= 400) {
          await discard(response);
          return { ok: false, reason: "httpError", status: response.status };
        }

        const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
        if (!CONTENT_TYPES[accept].some((type) => contentType.startsWith(type))) {
          await discard(response);
          return { ok: false, reason: "notHtml" };
        }

        const body = await readCapped(response.body, maxBytes, contentType);
        if (body === null) return { ok: false, reason: "tooLarge" };
        return { ok: true, url: url.href, status: response.status, body };
      }
    } catch (error) {
      return { ok: false, reason: signal.aborted ? "timeout" : classifyError(error) };
    }
  };

// every server fetch of a url that came from a user, a website or OSM goes through this
export const safeFetch = createSafeFetch();
