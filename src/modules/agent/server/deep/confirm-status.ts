import "server-only";

import type { PageFetcher } from "../lib/check-site";
import type { FetchPageResult } from "../lib/fetch-page";
import { isAccessWall } from "./page-check";

export type ConfirmedStatus = "error" | "ok" | "unchecked";
export type ConfirmStatus = (url: string) => Promise<ConfirmedStatus>;

// safeFetch checks the status before the body, so notHtml and tooLarge still mean the server answered below 400
export const confirmedStatusOf = (result: FetchPageResult): ConfirmedStatus => {
  if (result.ok) return "ok";
  switch (result.reason) {
    case "httpError":
      if (result.status === undefined || isAccessWall(result.status)) return "unchecked";
      return result.status >= 400 ? "error" : "unchecked";
    case "notHtml":
    case "tooLarge":
      return "ok";
    case "timeout":
    case "unreachable":
    case "blocked":
    case "robotsBlocked":
      return "unchecked";
  }
};

// a second look outside the browser, through safeFetch, so the SSRF guard, robots.txt and our user agent apply
export const createConfirmStatus =
  (fetchPage: PageFetcher): ConfirmStatus =>
  async (url) => {
    try {
      return confirmedStatusOf(await fetchPage(url));
    } catch {
      return "unchecked";
    }
  };
