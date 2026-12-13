import { describe, expect, it } from "vitest";

import { isFictitiousPlace } from "./fictitious";

describe("isFictitiousPlace", () => {
  it("knows the demo's own ids", () => {
    expect(isFictitiousPlace({ overtureId: "demo_cafe_bloom", osmId: null })).toBe(true);
    expect(isFictitiousPlace({ overtureId: null, osmId: -42 })).toBe(true);
  });

  it("leaves real Overture and OSM places alone", () => {
    expect(isFictitiousPlace({ overtureId: "08f3966a2b6c8d0e03a5c1b9f7e2d4c6", osmId: null })).toBe(false);
    expect(isFictitiousPlace({ overtureId: null, osmId: 9_000_000_031 })).toBe(false);
    expect(isFictitiousPlace({ overtureId: null, osmId: null })).toBe(false);
  });
});
