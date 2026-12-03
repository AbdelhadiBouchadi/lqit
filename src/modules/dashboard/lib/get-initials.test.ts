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

  it("keeps a letter outside the BMP whole, never half a surrogate pair", () => {
    // Indexing with [0] would give two lone high surrogates ("\uD835\uD835") here.
    expect(getInitials("𝒜mina 𝒵iani")).toBe("𝒜𝒵");
  });
});
