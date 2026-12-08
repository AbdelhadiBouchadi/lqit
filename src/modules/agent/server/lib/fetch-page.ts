import "server-only";

import { env } from "@/env";

import { htmlToText } from "./html-to-text";
import { isAllowedByRobots } from "./robots";
import { safeFetch as defaultSafeFetch, type SafeFetchFailure } from "./safe-fetch";

const AGENT_TOKEN = "Lqit";
export const LQIT_USER_AGENT = `${AGENT_TOKEN}/1.0 (+${env.NEXT_PUBLIC_APP_URL})`;

export type FetchPageResult =
  | { ok: true; url: string; html: string; text: string }
  | { ok: false; reason: SafeFetchFailure | "robotsBlocked" };

// one fetcher per run: robots.txt is read once per origin and forgotten when the run ends
export const createPageFetcher = (safeFetch = defaultSafeFetch) => {
  const robotsByOrigin = new Map<string, Promise<string>>();

  const robotsFor = (origin: string) => {
    let robots = robotsByOrigin.get(origin);
    if (!robots) {
      // a missing or broken robots.txt means no rules, like most crawlers read it
      robots = safeFetch(`${origin}/robots.txt`, { userAgent: LQIT_USER_AGENT, accept: "text" }).then((result) =>
        result.ok ? result.body : "",
      );
      robotsByOrigin.set(origin, robots);
    }
    return robots;
  };

  return async (rawUrl: string): Promise<FetchPageResult> => {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return { ok: false, reason: "blocked" };
    }
    if (!isAllowedByRobots(await robotsFor(url.origin), AGENT_TOKEN, url.pathname)) {
      return { ok: false, reason: "robotsBlocked" };
    }

    const result = await safeFetch(url.href, { userAgent: LQIT_USER_AGENT, accept: "html" });
    if (!result.ok) return { ok: false, reason: result.reason };
    return { ok: true, url: result.url, html: result.body, text: htmlToText(result.body) };
  };
};
