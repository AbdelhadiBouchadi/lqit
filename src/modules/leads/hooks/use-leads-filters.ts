"use client";

import { useQueryStates } from "nuqs";

import { leadsFilterParsers, leadsUrlKeys } from "../params";

export const useLeadsFilters = () => useQueryStates(leadsFilterParsers, { urlKeys: leadsUrlKeys });
