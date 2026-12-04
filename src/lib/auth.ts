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
 * E-mail and password only: no e-mail verification and no password reset (there's no free e-mail provider), no
 * OAuth, no roles.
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
  // Lets Server Actions and Server Components set cookies through next/headers. Must stay the last plugin.
  plugins: [nextCookies()],
});

/**
 * Validated against the database, unlike the cookie check in proxy.ts. cache() runs it once per server request
 * however many callers ask: the (auth) layout, a page and the tRPC context rendered for it share one lookup.
 */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
