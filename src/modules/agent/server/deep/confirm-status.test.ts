import { describe, expect, it } from "vitest";

import { confirmedStatusOf, createConfirmStatus } from "./confirm-status";

describe("confirmStatus", () => {
  it("reads a 4xx or 5xx as an error and any answer below 400 as ok", () => {
    expect(confirmedStatusOf({ ok: false, reason: "httpError", status: 404 })).toBe("error");
    expect(confirmedStatusOf({ ok: false, reason: "httpError", status: 503 })).toBe("error");
    expect(confirmedStatusOf({ ok: true, url: "https://brasserie-lamia.ma/menu", html: "", text: "" })).toBe("ok");
    // a pdf menu or a large page still answered 200
    expect(confirmedStatusOf({ ok: false, reason: "notHtml" })).toBe("ok");
    expect(confirmedStatusOf({ ok: false, reason: "tooLarge" })).toBe("ok");
  });

  it("reads an access wall as unchecked, never as a broken page", () => {
    for (const status of [401, 403, 407, 429]) expect(confirmedStatusOf({ ok: false, reason: "httpError", status })).toBe("unchecked");
    expect(confirmedStatusOf({ ok: false, reason: "httpError", status: 404 })).toBe("error");
    expect(confirmedStatusOf({ ok: false, reason: "httpError", status: 503 })).toBe("error");
  });

  it("calls anything it couldn't check unchecked, never an error", () => {
    for (const reason of ["timeout", "unreachable", "blocked", "robotsBlocked"] as const) {
      expect(confirmedStatusOf({ ok: false, reason })).toBe("unchecked");
    }
  });

  it("turns a fetcher that throws into unchecked", async () => {
    const confirm = createConfirmStatus(async () => {
      throw new Error("socket hang up");
    });
    await expect(confirm("https://brasserie-lamia.ma/menu")).resolves.toBe("unchecked");
  });
});
