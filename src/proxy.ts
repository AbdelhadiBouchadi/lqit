import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";

/**
 * Routes reachable without a session cookie because they authenticate THEMSELVES (a cron secret, a webhook
 * signature). Exact paths, never a prefix. Empty in v1: Trigger.dev tasks write to Neon directly and never call the
 * app, and the demo signs in like any account. A path goes in only when its route exists and checks its own caller.
 */
export const SELF_AUTHENTICATED_PATHS: readonly string[] = [];

/**
 * Tier 1 of docs/02-auth.md §3: a UX shortcut, never a security control. Deleting this file must not open a single
 * hole: every protected page re-checks the session and every procedure is `protectedProcedure`.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (SELF_AUTHENTICATED_PATHS.includes(pathname)) return NextResponse.next();

  // OPTIMISTIC ONLY: cookie presence, not validity. No database, no getSession: it runs on every matched request.
  // It never bounces a signed-in user away from /connexion: with a stale cookie that would loop. The (auth) layout
  // does that with a real session.
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL(AUTH_SIGN_IN_PATH, request.url));
  }
  return NextResponse.next();
}

// Keep the matcher narrow: a matched route costs a Node invocation. The branch that adds a route adds it here.
// /connexion and /inscription are absent: the proxy has nothing to do there.
// /api/* is absent: tRPC procedures and Better Auth's handler check the caller themselves.
export const config = {
  matcher: [
    "/recherches/:path*",
    "/leads/:path*",
    "/icp/:path*",
    "/entreprise/:path*",
    "/bienvenue/:path*",
    "/systeme",
  ],
};
