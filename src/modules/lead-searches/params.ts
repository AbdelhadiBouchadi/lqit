import { createLoader, parseAsInteger, parseAsString } from "nuqs/server";

export const searchesParsers = {
  page: parseAsInteger.withDefault(1),
};

export const loadSearchesParams = createLoader(searchesParsers);

export const newSearchParsers = {
  icp: parseAsString,
};

export const loadNewSearchParams = createLoader(newSearchParsers);
