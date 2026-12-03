import { describe, expect, it } from "vitest";

import { getScoreBand } from "./score-band";

describe("getScoreBand", () => {
  it.each([
    [100, "high"],
    [75, "high"],
    [74, "medium"],
    [50, "medium"],
    [49, "low"],
    [0, "low"],
  ] as const)("%i → %s", (score, band) => {
    expect(getScoreBand(score)).toBe(band);
  });

  it("clamps out-of-range scores", () => {
    expect(getScoreBand(140)).toBe("high");
    expect(getScoreBand(-3)).toBe("low");
  });
});
