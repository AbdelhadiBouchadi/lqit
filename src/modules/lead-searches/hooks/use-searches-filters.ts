"use client";

import { useQueryStates } from "nuqs";

import { searchesParsers } from "../params";

export const useSearchesFilters = () => useQueryStates(searchesParsers, { history: "push" });
