import { describe, expect, it } from "vitest";

import { isAllowedByRobots } from "./robots";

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
