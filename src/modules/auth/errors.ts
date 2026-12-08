import { AUTH_ERROR_MESSAGE_KEYS, type AuthErrorMessageKey } from "./constants";

const HTTP_TOO_MANY_REQUESTS = 429;

const isMappedCode = (code: string): code is keyof typeof AUTH_ERROR_MESSAGE_KEYS =>
  Object.hasOwn(AUTH_ERROR_MESSAGE_KEYS, code);

/** The only translation point for auth errors. Never render `error.message`: it's English. */
export const getAuthErrorMessageKey = (code?: string | null, status?: number | null): AuthErrorMessageKey => {
  // Better Auth's limiter answers 429 with a message and no code; a plugin's 429 may carry one. Either way the
  // user must wait, whatever the code says
  if (status === HTTP_TOO_MANY_REQUESTS) return "auth.errors.tooManyRequests";
  if (code && isMappedCode(code)) return AUTH_ERROR_MESSAGE_KEYS[code];
  // No HTTP status: the request never reached the server, a connection problem.
  if (status === undefined || status === null || status === 0) return "auth.errors.network";
  return "auth.errors.default";
};
