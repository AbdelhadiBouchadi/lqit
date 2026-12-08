import { describe, expect, it } from "vitest";

import { AUTH_RATE_LIMIT } from "./constants";

describe("AUTH_RATE_LIMIT", () => {
  it("keeps counters in Postgres, not in a function instance's memory", () => {
    expect(AUTH_RATE_LIMIT.storage).toBe("database");
  });

  it("is stricter on sign-in and sign-up than the default rule", () => {
    expect(AUTH_RATE_LIMIT.customRules["/sign-in/email"]).toEqual({ window: 60, max: 5 });
    expect(AUTH_RATE_LIMIT.customRules["/sign-up/email"]).toEqual({ window: 3600, max: 5 });
    expect(AUTH_RATE_LIMIT).toMatchObject({ window: 60, max: 100 });
  });

  it("never counts get-session, which the client calls on every focus", () => {
    expect(AUTH_RATE_LIMIT.customRules["/get-session"]).toBe(false);
  });

  it("leaves enabled to Better Auth, which turns the limiter off in dev", () => {
    expect(AUTH_RATE_LIMIT).not.toHaveProperty("enabled");
  });
});
