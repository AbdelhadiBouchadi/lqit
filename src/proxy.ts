import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

import { env } from "@/env";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { LIVE_VIEW_ORIGIN } from "@/modules/deep-search/live-view";

// routes that check their own caller (cron secret, webhook signature), exact paths only
export const SELF_AUTHENTICATED_PATHS: readonly string[] = [];

// pages that bounce to /connexion without a session cookie; /api never reaches the proxy
export const PROTECTED_PREFIXES = [
  "/recherches",
  "/leads",
  "/icp",
  "/entreprise",
  "/bienvenue",
  "/systeme",
] as const;

export const isProtectedPath = (pathname: string) =>
  PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

export const TRIGGER_REALTIME_ORIGIN = "https://api.trigger.dev";

export const buildCsp = (nonce: string, isDev: boolean) =>
  [
    "default-src 'self'",
    // react uses eval in dev to rebuild server error stacks
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // base ui, the sidebar and sonner write style attributes, which a nonce can't cover
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    // trigger.dev realtime for the live progress screens
    `connect-src 'self' ${TRIGGER_REALTIME_ORIGIN}`,
    // the deep search's live browser; its own websocket runs under the frame's policy, not ours
    `frame-src ${LIVE_VIEW_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // dev runs on plain http
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

// cookie presence only, no db: the page checks the real session.
// never bounce away from /connexion, a stale cookie would loop
const needsSessionRedirect = (request: NextRequest) => {
  const { pathname } = request.nextUrl;
  if (SELF_AUTHENTICATED_PATHS.includes(pathname)) return false;
  return isProtectedPath(pathname) && !getSessionCookie(request);
};

// a ux shortcut, not a security control: every page and procedure checks the session again
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce, env.NODE_ENV === "development");

  // next stamps its own scripts from the request csp; x-nonce is for next-themes
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = needsSessionRedirect(request)
    ? NextResponse.redirect(new URL(AUTH_SIGN_IN_PATH, request.url))
    : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

// every page needs its own nonce; prefetched rsc payloads have no html to protect
export const config = {
  matcher: [
    {
      source:
        "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|opengraph-image|brand/|icons/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
