import { describe, expect, it } from "vitest";

import { clampPage, getPageItems, getPageRange } from "./pagination";

describe("clampPage", () => {
  it("keeps a valid page", () => expect(clampPage(3, 4)).toBe(3));
  it("clamps above and below", () => {
    expect(clampPage(9, 4)).toBe(4);
    expect(clampPage(0, 4)).toBe(1);
    expect(clampPage(-2, 4)).toBe(1);
  });
  it("returns 1 when there are no pages or the input is not a number", () => {
    expect(clampPage(2, 0)).toBe(1);
    expect(clampPage(Number.NaN, 4)).toBe(1);
  });
});

describe("getPageRange", () => {
  it("matches «1 à 10 sur 37 leads»", () => expect(getPageRange({ page: 1, pageSize: 10, total: 37 })).toEqual({ from: 1, to: 10 }));
  it("ends on the total on the last page", () =>
    expect(getPageRange({ page: 4, pageSize: 10, total: 37 })).toEqual({ from: 31, to: 37 }));
  it("clamps a page past the end", () => expect(getPageRange({ page: 9, pageSize: 10, total: 37 })).toEqual({ from: 31, to: 37 }));
  it("is empty without rows", () => expect(getPageRange({ page: 1, pageSize: 10, total: 0 })).toEqual({ from: 0, to: 0 }));
});

describe("getPageItems", () => {
  it("shows every page when they fit", () => expect(getPageItems(1, 4)).toEqual([1, 2, 3, 4]));
  it("has nothing for zero pages", () => expect(getPageItems(1, 0)).toEqual([]));
  it("collapses the end near the start", () => expect(getPageItems(1, 20)).toEqual([1, 2, 3, 4, 5, "ellipsis-end", 20]));
  it("collapses both sides in the middle", () =>
    expect(getPageItems(10, 20)).toEqual([1, "ellipsis-start", 9, 10, 11, "ellipsis-end", 20]));
  it("collapses the start near the end", () =>
    expect(getPageItems(20, 20)).toEqual([1, "ellipsis-start", 16, 17, 18, 19, 20]));
  it("always has the same number of slots once collapsed", () => {
    for (let page = 1; page <= 20; page += 1) expect(getPageItems(page, 20)).toHaveLength(7);
  });
});
