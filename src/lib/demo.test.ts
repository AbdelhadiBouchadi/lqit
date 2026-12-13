import { describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: { DEMO_ACCOUNT_EMAIL: "demo@lqit.app", NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL: undefined } }));

const { assertNotDemo, isDemoUser } = await import("./demo");

describe("isDemoUser", () => {
  it("matches the demo e-mail whatever its case or spaces", () => {
    expect(isDemoUser({ email: "demo@lqit.app" })).toBe(true);
    expect(isDemoUser({ email: " Demo@LQIT.app " })).toBe(true);
  });

  it("never matches anyone else, or nobody", () => {
    expect(isDemoUser({ email: "salma@studionakhla.ma" })).toBe(false);
    expect(isDemoUser({ email: "demo@lqit.app.evil.test" })).toBe(false);
    expect(isDemoUser(null)).toBe(false);
  });
});

describe("assertNotDemo", () => {
  it("refuses the demo with FORBIDDEN and the read-only key", () => {
    expect(() => assertNotDemo({ email: "demo@lqit.app" })).toThrow(expect.objectContaining({ code: "FORBIDDEN", message: "errors.demo.readOnlyAction" }));
  });

  it("lets a real account through", () => {
    expect(() => assertNotDemo({ email: "salma@studionakhla.ma" })).not.toThrow();
  });
});
