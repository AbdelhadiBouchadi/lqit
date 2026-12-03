import { describe, expect, it } from "vitest";

import { describedBy } from "./described-by";

describe("describedBy", () => {
  it("joins the present ids in order", () => {
    expect(describedBy("email-error", false, "form-error")).toBe("email-error form-error");
  });

  it("gives undefined when no id applies", () => {
    expect(describedBy(undefined, null, false)).toBeUndefined();
  });
});
