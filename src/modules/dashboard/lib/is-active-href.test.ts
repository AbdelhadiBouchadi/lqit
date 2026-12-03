import { describe, expect, it } from "vitest";

import { isActiveHref } from "./is-active-href";

describe("isActiveHref", () => {
  it("matches the exact path", () => expect(isActiveHref("/recherches", "/recherches")).toBe(true));

  it("matches pages under the section", () => {
    expect(isActiveHref("/recherches/nouvelle", "/recherches")).toBe(true);
    expect(isActiveHref("/recherches/r_8kq2m", "/recherches")).toBe(true);
    expect(isActiveHref("/leads/abc/preuves", "/leads")).toBe(true);
  });

  it("ignores a trailing slash", () => expect(isActiveHref("/leads/", "/leads")).toBe(true));

  it("does not match a shared prefix", () => {
    expect(isActiveHref("/leadsx", "/leads")).toBe(false);
    expect(isActiveHref("/icp-archive", "/icp")).toBe(false);
  });

  it("does not match another section", () => expect(isActiveHref("/leads", "/recherches")).toBe(false));

  it("treats / as exact only", () => {
    expect(isActiveHref("/", "/")).toBe(true);
    expect(isActiveHref("/recherches", "/")).toBe(false);
  });

  it("is false without a pathname", () => expect(isActiveHref(null, "/leads")).toBe(false));
});
