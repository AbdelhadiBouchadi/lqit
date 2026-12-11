import { createSerializer } from "nuqs/server";
import { describe, expect, it } from "vitest";

import { draftParsers, draftUrlKeys, loadDraftParams } from "./params";

const serialize = createSerializer(draftParsers, { urlKeys: draftUrlKeys });

describe("draft url state", () => {
  it("reads the French values back to the enums", async () => {
    expect(await loadDraftParams({ brouillon: "appel", langue: "darija" })).toEqual({ draftChannel: "call", draftLanguage: "darija_latin" });
    expect(await loadDraftParams({ brouillon: "whatsapp" })).toEqual({ draftChannel: "whatsapp", draftLanguage: "fr" });
  });

  it("treats unknown values as absent", async () => {
    expect(await loadDraftParams({ brouillon: "call", langue: "darija_latin" })).toEqual({ draftChannel: null, draftLanguage: "fr" });
  });

  it("writes French values and leaves the default language out", () => {
    expect(serialize({ draftChannel: "call", draftLanguage: "darija_latin" })).toBe("?brouillon=appel&langue=darija");
    expect(serialize({ draftChannel: "email", draftLanguage: "fr" })).toBe("?brouillon=email");
  });
});
