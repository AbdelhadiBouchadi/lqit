import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { cache } from "react";

import { db } from "@/database";
import * as schema from "@/database/schema";
import { env } from "@/env";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/modules/auth/constants";

/**
 * The Better Auth server instance (docs/02-auth.md §1). Open sign-up with e-mail and password; nothing else in v1:
 * no e-mail verification and no password reset (no free e-mail provider, docs/11-zero-cost.md), no OAuth, no roles,
 * no organization plugin. Read the session with `auth.api.getSession({ headers: await headers() })`.
 */
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: "pg", schema: { ...schema } }),
  emailAndPassword: {
    enabled: true,
    // The same bounds as signUpSchema: the form rejects first, the server is the authority.
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    // Sign-up signs the user in, so the form can go straight to the app.
    autoSignIn: true,
  },
  // Lets Server Actions and Server Components set cookies through next/headers. MUST stay the last plugin.
  plugins: [nextCookies()],
});

/**
 * The request's session, validated against the database: the trusted read of docs/02-auth.md §3 (tiers 2 and 3).
 * cache() runs it once per server request however many callers ask: the (auth) layout, a page and the tRPC context
 * rendered for it share one lookup. Null when signed out or the cookie is stale.
 */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
