import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { useIsClient } from "./use-is-client";

const Probe = () => <span>{String(useIsClient())}</span>;

// The client branch (true after hydration) needs a DOM; the e2e theme test covers it through the switch.
describe("useIsClient", () => {
  it("is false in the server render, so the HTML never depends on browser-only state", () => {
    expect(renderToString(<Probe />)).toBe("<span>false</span>");
  });
});
