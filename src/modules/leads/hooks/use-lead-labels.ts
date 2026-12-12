"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";

import { placeLabel } from "@/lib/morocco-cities";

import type { SignalParams } from "../schemas";

const SUMMARY_PREFIX = "signals.summary.";

type MessageValues = Record<string, string | number>;

const toValues = (params: SignalParams): MessageValues =>
  Object.fromEntries(
    Object.entries(params).flatMap(([key, value]) => (value === null ? [] : [[key, typeof value === "boolean" ? String(value) : value]])),
  );

// the key is stored with the signal: anything outside the summaries, or unknown, gives null and the badge stands alone
export const useSignalSummary = () => {
  const t = useTranslations("signals.summary");
  return useCallback(
    (signal: { summaryKey: string; summaryParams: SignalParams }): string | null => {
      if (!signal.summaryKey.startsWith(SUMMARY_PREFIX)) return null;
      const key = signal.summaryKey.slice(SUMMARY_PREFIX.length) as Parameters<typeof t>[0];
      if (!t.has(key)) return null;
      return t(key, toValues(signal.summaryParams));
    },
    [t],
  );
};

// the neighbourhood read on the site, else Overture's locality in French, else the profile's city; never the raw locality
export const usePlaceText = () => {
  const t = useTranslations();
  return useCallback(
    (lead: { neighbourhood: string | null; locality: string | null; cityKey: string | null }): string | null => {
      const label = placeLabel(lead);
      if (!label) return null;
      return label.kind === "city" ? t(label.labelKey) : label.text;
    },
    [t],
  );
};
