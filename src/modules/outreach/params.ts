import { createLoader, createParser } from "nuqs/server";

import { CHANNEL_URL_VALUES, type DraftChannel, type DraftLanguage, LANGUAGE_URL_VALUES } from "./constants";

// a value from the address bar goes back to its enum, anything else reads as absent
const fromUrl = <T extends string>(values: Record<T, string>) => {
  const entries = Object.entries(values) as [T, string][];
  return createParser<T>({
    parse: (raw) => entries.find(([, url]) => url === raw)?.[0] ?? null,
    serialize: (value) => values[value],
  });
};

export const parseChannel = fromUrl<DraftChannel>(CHANNEL_URL_VALUES);
export const parseLanguage = fromUrl<DraftLanguage>(LANGUAGE_URL_VALUES);

// null channel: the sheet is closed
export const draftParsers = {
  draftChannel: parseChannel,
  draftLanguage: parseLanguage.withDefault("fr").withOptions({ clearOnDefault: true }),
};

export const draftUrlKeys = { draftChannel: "brouillon", draftLanguage: "langue" } as const;

export const loadDraftParams = createLoader(draftParsers, { urlKeys: draftUrlKeys });
