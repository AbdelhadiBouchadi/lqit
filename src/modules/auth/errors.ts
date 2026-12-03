import { AUTH_ERROR_MESSAGE_KEYS, type AuthErrorMessageKey } from "./constants";

const HTTP_TOO_MANY_REQUESTS = 429;

const isMappedCode = (code: string): code is keyof typeof AUTH_ERROR_MESSAGE_KEYS =>
  Object.hasOwn(AUTH_ERROR_MESSAGE_KEYS, code);

/**
 * Better Auth error → message key: the only translation point for auth errors (docs/02-auth.md §5.5). Pure, no
 * better-auth import, covered by Vitest. Never render `error.message`: it's English.
 */
export const getAuthErrorMessageKey = (code?: string | null, status?: number | null): AuthErrorMessageKey => {
  if (code && isMappedCode(code)) return AUTH_ERROR_MESSAGE_KEYS[code];
  // Better Auth's rate limiter answers 429 with a message and no code.
  if (status === HTTP_TOO_MANY_REQUESTS) return "auth.errors.tooManyRequests";
  // No HTTP status: the request never reached the server, a connection problem.
  if (status === undefined || status === null || status === 0) return "auth.errors.network";
  return "auth.errors.default";
};
