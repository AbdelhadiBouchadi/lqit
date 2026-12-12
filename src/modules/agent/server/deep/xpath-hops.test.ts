import { describe, expect, it } from "vitest";

import { splitDeepXPath } from "./xpath-hops";

describe("splitDeepXPath", () => {
  it("keeps a plain XPath in one piece", () => {
    expect(splitDeepXPath("xpath=/html[1]/body[1]/nav[1]/a[2]")).toEqual([{ path: "/html[1]/body[1]/nav[1]/a[2]", enter: null }]);
    expect(splitDeepXPath("//a[1]")).toEqual([{ path: "//a[1]", enter: null }]);
  });

  it("goes on in the frame's document after an iframe step", () => {
    expect(splitDeepXPath("/html[1]/body[1]/iframe[2]/html[1]/body[1]/a[1]")).toEqual([
      { path: "/html[1]/body[1]/iframe[2]", enter: "frame" },
      { path: "/html[1]/body[1]/a[1]", enter: null },
    ]);
  });

  it("goes on inside the shadow root after a // that follows an element", () => {
    expect(splitDeepXPath("/html[1]/body[1]/booking-widget[1]//div[1]/a[1]")).toEqual([
      { path: "/html[1]/body[1]/booking-widget[1]", enter: "shadow" },
      { path: "/div[1]/a[1]", enter: null },
    ]);
  });

  it("chains a frame and a shadow root", () => {
    expect(splitDeepXPath("/html[1]/body[1]/frame[1]/html[1]/body[1]/x-menu[1]//a[3]").map((hop) => hop.enter)).toEqual(["frame", "shadow", null]);
  });
});
