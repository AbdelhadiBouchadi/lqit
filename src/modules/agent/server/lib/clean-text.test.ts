import { describe, expect, it } from "vitest";

import { cleanText } from "./clean-text";

describe("cleanText", () => {
  it("collapses whitespace and line breaks", () => {
    expect(cleanText("  Gobelets\n\n en   carton\t imprimés  ")).toBe("Gobelets en carton imprimés");
  });

  it("removes control and zero-width characters", () => {
    expect(cleanText("Atlas\u0000 Embal​lage\u0007")).toBe("Atlas Emballage");
    expect(cleanText("﻿Livraison⁠ en 48 h")).toBe("Livraison en 48 h");
  });

  it("removes bidi overrides that could reorder text", () => {
    expect(cleanText("prix ‮0001‬ dh")).toBe("prix 0001 dh");
  });

  it("keeps accents, arabic and non-breaking spaces as plain spaces", () => {
    expect(cleanText("Fabriqué à Aïn Sebaâ")).toBe("Fabriqué à Aïn Sebaâ");
    expect(cleanText("لقيت")).toBe("لقيت");
    expect(cleanText("1 000 pièces")).toBe("1 000 pièces");
  });
});
