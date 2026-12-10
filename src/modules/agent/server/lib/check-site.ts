import "server-only";

import type { FetchPageResult } from "./fetch-page";
import { isParkedOrEmpty, type SiteCheck } from "./site-signals";

export type PageFetcher = (url: string) => Promise<FetchPageResult>;
export type LcpProbe = (url: string) => Promise<number | null>;

export interface CheckedSite {
  check: SiteCheck;
  // kept so reading the site later doesn't fetch the home page twice
  home: Extract<FetchPageResult, { ok: true }> | null;
}

const withProtocol = (url: string, protocol: "http:" | "https:") => {
  const next = new URL(url);
  next.protocol = protocol;
  return next.href;
};

const timed = async (fetchPage: PageFetcher, url: string, now: () => number) => {
  const start = now();
  const result = await fetchPage(url);
  return { result, elapsedMs: now() - start };
};

// https first even when the listing says http: many sites serve both and the listing is old
export const checkSite = async (
  url: string,
  { fetchPage, probeLcp, now = Date.now }: { fetchPage: PageFetcher; probeLcp: LcpProbe; now?: () => number },
): Promise<CheckedSite> => {
  let attempt = await timed(fetchPage, withProtocol(url, "https:"), now);
  let httpsWorks = attempt.result.ok;

  if (!attempt.result.ok && (attempt.result.reason === "unreachable" || attempt.result.reason === "timeout")) {
    const plain = await timed(fetchPage, withProtocol(url, "http:"), now);
    if (plain.result.ok) {
      attempt = plain;
      httpsWorks = false;
    }
  }

  const { result, elapsedMs } = attempt;
  if (!result.ok) {
    return {
      check: {
        url,
        finalUrl: null,
        ok: false,
        failure: result.reason,
        status: result.status ?? null,
        https: true,
        elapsedMs,
        lcpMs: null,
        lcpSource: null,
      },
      home: null,
    };
  }

  const https = httpsWorks && new URL(result.url).protocol === "https:";
  const emptiness = isParkedOrEmpty(result.text);
  if (emptiness) {
    return {
      check: { url, finalUrl: result.url, ok: false, failure: emptiness, status: 200, https, elapsedMs, lcpMs: null, lcpSource: null },
      home: null,
    };
  }

  const psiLcp = await probeLcp(result.url);
  return {
    check: {
      url,
      finalUrl: result.url,
      ok: true,
      failure: null,
      status: 200,
      https,
      elapsedMs,
      lcpMs: psiLcp ?? elapsedMs,
      lcpSource: psiLcp === null ? "fetch" : "pagespeed",
    },
    home: result,
  };
};
