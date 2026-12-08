import { describe, expect, it } from "vitest";

import messages from "@/messages/fr.json";

import { AUTH_ERROR_MESSAGE_KEYS } from "./constants";
import { getAuthErrorMessageKey } from "./errors";

describe("getAuthErrorMessageKey", () => {
  it.each([
    ["INVALID_EMAIL_OR_PASSWORD", 401, "auth.errors.invalidCredentials"],
    ["INVALID_EMAIL", 400, "auth.errors.invalidEmail"],
    ["USER_ALREADY_EXISTS", 422, "auth.errors.emailTaken"],
    ["USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", 422, "auth.errors.emailTaken"],
    ["PASSWORD_TOO_SHORT", 400, "auth.errors.passwordTooShort"],
    ["PASSWORD_TOO_LONG", 400, "auth.errors.passwordTooLong"],
  ])("maps %s to its key", (code, status, key) => {
    expect(getAuthErrorMessageKey(code, status)).toBe(key);
  });

  it.each([undefined, null, "TOO_MANY_ATTEMPTS", "INVALID_EMAIL_OR_PASSWORD"])(
    "maps a 429 with code %s to tooManyRequests",
    (code) => {
      expect(getAuthErrorMessageKey(code, 429)).toBe("auth.errors.tooManyRequests");
    },
  );

  it("maps an unknown code with a status to the default message", () => {
    expect(getAuthErrorMessageKey("SOMETHING_NEW", 500)).toBe("auth.errors.default");
    expect(getAuthErrorMessageKey(null, 400)).toBe("auth.errors.default");
  });

  it.each([0, undefined, null])("maps status %s (no response) to the network message", (status) => {
    expect(getAuthErrorMessageKey(undefined, status)).toBe("auth.errors.network");
    expect(getAuthErrorMessageKey("SOMETHING_NEW", status)).toBe("auth.errors.network");
  });

  it("ignores inherited object keys", () => {
    expect(getAuthErrorMessageKey("toString", 400)).toBe("auth.errors.default");
  });

  it("only returns keys fr.json defines", () => {
    const authErrors = messages.auth.errors as Record<string, string>;
    const keys = [
      ...Object.values(AUTH_ERROR_MESSAGE_KEYS),
      "auth.errors.tooManyRequests",
      "auth.errors.network",
      "auth.errors.default",
    ];
    for (const key of keys) expect(authErrors[key.replace("auth.errors.", "")]).toEqual(expect.any(String));
  });
});
