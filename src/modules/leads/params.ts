import { createLoader, createSerializer, parseAsArrayOf, parseAsInteger, parseAsNumberLiteral, parseAsString, parseAsStringLiteral, type UrlKeys } from "nuqs/server";

import { NEED_SIGNAL_KEYS } from "@/modules/icps/constants";

import { LEAD_SORTS, LEAD_SOURCES, LEAD_STATUSES, MIN_SCORES } from "./constants";

const cleared = { clearOnDefault: true } as const;

export const leadsFilterParsers = {
  search: parseAsString.withDefault("").withOptions(cleared),
  minScore: parseAsNumberLiteral(MIN_SCORES).withDefault(0).withOptions(cleared),
  signals: parseAsArrayOf(parseAsStringLiteral(NEED_SIGNAL_KEYS)).withDefault([]).withOptions(cleared),
  statuses: parseAsArrayOf(parseAsStringLiteral(LEAD_STATUSES)).withDefault([]).withOptions(cleared),
  icpId: parseAsString,
  source: parseAsStringLiteral(LEAD_SOURCES),
  searchId: parseAsString,
  sort: parseAsStringLiteral(LEAD_SORTS).withDefault("score").withOptions(cleared),
  page: parseAsInteger.withDefault(1).withOptions(cleared),
};

// code keys stay English, the address bar reads French
export const leadsUrlKeys: UrlKeys<typeof leadsFilterParsers> = {
  search: "q",
  minScore: "score",
  signals: "signal",
  statuses: "statut",
  icpId: "icp",
  source: "source",
  searchId: "recherche",
  sort: "tri",
  page: "page",
};

export const loadLeadsParams = createLoader(leadsFilterParsers, { urlKeys: leadsUrlKeys });

// «?score=50&tri=need»: the lead page and its neighbours keep the table's filters
export const serializeLeadsFilters = createSerializer(leadsFilterParsers, { urlKeys: leadsUrlKeys });
