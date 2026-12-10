import "server-only";

import { env } from "@/env";

import { htmlToText } from "./html-to-text";
import { isAllowedByRobots } from "./robots";
import { safeFetch as defaultSafeFetch, type SafeFetchFailure, type SafeFetchResult } from "./safe-fetch";

const AGENT_TOKEN = "Lqit";
export const LQIT_USER_AGENT = `${AGENT_TOKEN}/1.0 (+${env.NEXT_PUBLIC_APP_URL})`;

export type FetchPageResult =
  | { ok: true; url: string; html: string; text: string }
  | { ok: false; reason: SafeFetchFailure; status?: number };

export type RobotsAccess = { kind: "rules"; robotsTxt: string } | { kind: "disallowAll" } | { kind: "blocked" };

// a missing robots.txt means no rules; a server that can't answer for it closes the whole origin (RFC 9309 2.3.1)
export const robotsAccessFrom = (result: SafeFetchResult): RobotsAccess => {
  if (result.ok) return { kind: "rules", robotsTxt: result.body };
  switch (result.reason) {
    case "blocked":
      return { kind: "blocked" };
    case "httpError":
      return result.status !== undefined && result.status < 500 ? { kind: "rules", robotsTxt: "" } : { kind: "disallowAll" };
    // single-page apps answer /robots.txt with their html shell
    case "notHtml":
    case "tooLarge":
      return { kind: "rules", robotsTxt: "" };
    case "timeout":
    case "unreachable":
    case "robotsBlocked":
      return { kind: "disallowAll" };
  }
};

// one fetcher per run: robots.txt is read once per origin and forgotten when the run ends
export const createPageFetcher = (safeFetch = defaultSafeFetch) => {
  const robotsByOrigin = new Map<string, Promise<RobotsAccess>>();

  const robotsFor = (origin: string) => {
    let access = robotsByOrigin.get(origin);
    if (!access) {
      access = safeFetch(`${origin}/robots.txt`, { userAgent: LQIT_USER_AGENT, accept: "text" }).then(robotsAccessFrom);
      robotsByOrigin.set(origin, access);
    }
    return access;
  };

  return async (rawUrl: string): Promise<FetchPageResult> => {
    // a blocked robots.txt means a blocked host: report it as such, never as a robots refusal
    let blockedHost = false;
    const allowUrl = async (url: URL) => {
      const access = await robotsFor(url.origin);
      if (access.kind === "blocked") blockedHost = true;
      return access.kind === "rules" && isAllowedByRobots(access.robotsTxt, AGENT_TOKEN, url.pathname);
    };

    const result = await safeFetch(rawUrl, { userAgent: LQIT_USER_AGENT, accept: "html", allowUrl });
    if (!result.ok) return { ok: false, reason: blockedHost ? "blocked" : result.reason, status: result.status };
    return { ok: true, url: result.url, html: result.body, text: htmlToText(result.body) };
  };
};
