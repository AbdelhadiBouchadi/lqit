import { describe, expect, it } from "vitest";

import { BULK_MAX } from "./constants";
import { leadExportSchema } from "./schemas";

describe("leadExportSchema", () => {
  it("refuses an empty selection instead of exporting every lead", () => {
    expect(leadExportSchema.safeParse({ mode: "selection", ids: [] }).success).toBe(false);
  });

  it("refuses a selection past the bulk limit", () => {
    const ids = Array.from({ length: BULK_MAX + 1 }, (_, index) => `lead-${index}`);
    expect(leadExportSchema.safeParse({ mode: "selection", ids }).success).toBe(false);
  });

  it("exports a selection as its ids", () => {
    expect(leadExportSchema.parse({ mode: "selection", ids: ["a", "b"] })).toEqual({ mode: "selection", ids: ["a", "b"] });
  });

  it("exports filters with their defaults", () => {
    const parsed = leadExportSchema.parse({ mode: "filters", minScore: 75 });
    expect(parsed).toMatchObject({ mode: "filters", minScore: 75, search: "", statuses: [], sort: "score" });
  });

  it("refuses an input without a mode", () => {
    expect(leadExportSchema.safeParse({ ids: ["a"] }).success).toBe(false);
  });
});
