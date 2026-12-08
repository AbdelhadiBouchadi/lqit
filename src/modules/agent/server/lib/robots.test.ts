import { describe, expect, it } from "vitest";

import { isAllowedByRobots, normalizeRobotsPath } from "./robots";

const AGENT = "Lqit";

describe("isAllowedByRobots", () => {
  it("allows everything with an empty file or an empty disallow", () => {
    expect(isAllowedByRobots("", AGENT, "/")).toBe(true);
    expect(isAllowedByRobots("User-agent: *\nDisallow:", AGENT, "/produits")).toBe(true);
  });

  it("blocks a site closed to every crawler", () => {
    expect(isAllowedByRobots("User-agent: *\nDisallow: /", AGENT, "/")).toBe(false);
  });

  it("uses our own group over the wildcard", () => {
    const robots = "User-agent: *\nDisallow: /\n\nUser-agent: lqit\nAllow: /";
    expect(isAllowedByRobots(robots, AGENT, "/a-propos")).toBe(true);
  });

  it("lets the longest rule win, allow on a tie", () => {
    const robots = "User-agent: *\nDisallow: /produits\nAllow: /produits/gobelets\n";
    expect(isAllowedByRobots(robots, AGENT, "/produits/sacs")).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, "/produits/gobelets")).toBe(true);
    expect(isAllowedByRobots(robots, AGENT, "/a-propos")).toBe(true);
  });

  it("supports * and $ patterns", () => {
    const robots = "User-agent: *\nDisallow: /*.pdf$\nDisallow: /admin*";
    expect(isAllowedByRobots(robots, AGENT, "/catalogue.pdf")).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, "/catalogue.pdf.html")).toBe(true);
    expect(isAllowedByRobots(robots, AGENT, "/administration")).toBe(false);
  });

  it("groups consecutive user-agent lines and ignores comments", () => {
    const robots = "# hello\nUser-agent: googlebot\nUser-agent: lqit # nous\nDisallow: /prive\n";
    expect(isAllowedByRobots(robots, AGENT, "/prive/x")).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, "/public")).toBe(true);
  });
});

describe("robots matching, hostile and encoded input", () => {
  it("matches a pattern full of wildcards in linear time", () => {
    const robots = `User-agent: *\nDisallow: /${"*a".repeat(16)}b`;
    const path = `/produits/${"a".repeat(32)}`;
    const started = performance.now();
    expect(isAllowedByRobots(robots, AGENT, path)).toBe(true);
    expect(performance.now() - started).toBeLessThan(50);
  });

  it("compares a non-ascii rule with the percent-encoded path", () => {
    const robots = "User-agent: *\nDisallow: /produits/café";
    expect(isAllowedByRobots(robots, AGENT, "/produits/caf%C3%A9")).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, "/produits/caf%c3%a9")).toBe(false);
    expect(isAllowedByRobots(robots, AGENT, "/produits/cafe")).toBe(true);
  });

  it("never decodes an encoded slash", () => {
    const robots = "User-agent: *\nDisallow: /a/b";
    expect(isAllowedByRobots(robots, AGENT, "/a%2Fb")).toBe(true);
    expect(isAllowedByRobots(robots, AGENT, "/%61/b")).toBe(false);
  });
});

describe("normalizeRobotsPath", () => {
  it("encodes utf-8, upper-cases hex and decodes unreserved octets only", () => {
    expect(normalizeRobotsPath("/café")).toBe("/caf%C3%A9");
    expect(normalizeRobotsPath("/caf%c3%a9")).toBe("/caf%C3%A9");
    expect(normalizeRobotsPath("/%7Euser%2fx")).toBe("/~user%2Fx");
  });
});
