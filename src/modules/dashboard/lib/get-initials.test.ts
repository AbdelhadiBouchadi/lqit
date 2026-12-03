import { describe, expect, it } from "vitest";

import { getInitials } from "./get-initials";

describe("getInitials", () => {
  it.each([
    ["Salma Bennani", "SB"],
    ["  salma   el   bennani ", "SB"],
    ["Youssef", "Y"],
    ["Élodie Ait Ouarab", "ÉO"],
    ["", ""],
    ["   ", ""],
  ])("%j → %j", (name, initials) => {
    expect(getInitials(name)).toBe(initials);
  });
});
