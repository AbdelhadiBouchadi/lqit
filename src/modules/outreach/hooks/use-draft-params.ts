"use client";

import { useQueryStates } from "nuqs";

import { draftParsers, draftUrlKeys } from "../params";

export const useDraftParams = () => useQueryStates(draftParsers, { urlKeys: draftUrlKeys });
