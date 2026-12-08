/** proxy.ts imports this file, so nothing here may pull in React, a secret or a vendor client. */

import type { BetterAuthOptions } from "better-auth";

export const AUTH_SIGN_IN_PATH = "/connexion";
export const AUTH_SIGN_UP_PATH = "/inscription";

/** Where sign-in lands, and where the (auth) layout sends a user who is already signed in. */
export const AUTH_SUCCESS_REDIRECT = "/recherches";

/** TODO: "/bienvenue" once the onboarding page exists; until then a new account lands where a sign-in does. */
export const AUTH_SIGN_UP_REDIRECT = "/recherches";

export const AUTH_SIGN_OUT_REDIRECT = AUTH_SIGN_IN_PATH;

/** Shared by signUpSchema and Better Auth's own check in src/lib/auth.ts, so the two can never disagree. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 80;

/**
 * Counters live in Postgres: the in-memory default is per function instance on Vercel and resets on every cold start.
 * Off in dev (Better Auth's default), so local sign-ins and e2e runs never trip it. Keys are per IP and path.
 */
export const AUTH_RATE_LIMIT = {
  storage: "database",
  window: 60,
  max: 100,
  customRules: {
    // a password guesser gets 5 tries a minute per IP
    "/sign-in/email": { window: 60, max: 5 },
    // account farming: 5 sign-ups an hour per IP
    "/sign-up/email": { window: 3600, max: 5 },
    // the client polls it on focus; counting it would write a postgres row per page view
    "/get-session": false,
  },
} as const satisfies BetterAuthOptions["rateLimit"];

/**
 * Better Auth 1.7 error code → message key (codes from @better-auth/core `BASE_ERROR_CODES`). Codes absent from this
 * map fall back to `auth.errors.default`. A 429 maps by status first, code or not.
 */
export const AUTH_ERROR_MESSAGE_KEYS = {
  INVALID_EMAIL_OR_PASSWORD: "auth.errors.invalidCredentials",
  INVALID_EMAIL: "auth.errors.invalidEmail",
  USER_ALREADY_EXISTS: "auth.errors.emailTaken",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "auth.errors.emailTaken",
  PASSWORD_TOO_SHORT: "auth.errors.passwordTooShort",
  PASSWORD_TOO_LONG: "auth.errors.passwordTooLong",
} as const;

export type AuthErrorMessageKey =
  | (typeof AUTH_ERROR_MESSAGE_KEYS)[keyof typeof AUTH_ERROR_MESSAGE_KEYS]
  | "auth.errors.tooManyRequests"
  | "auth.errors.network"
  | "auth.errors.default";
