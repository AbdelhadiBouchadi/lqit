"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";

/** Procedures and Zod schemas carry message keys (errors.<slice>.<reason>), never French text. */
const MESSAGE_KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/;

/** The message of a tRPC/Zod error when it looks like a key; null otherwise (network failure, 500, raw text). */
export const getErrorMessageKey = (error: unknown): string | null => {
  const message =
    typeof error === "string"
      ? error
      : typeof error === "object" && error !== null && "message" in error && typeof error.message === "string"
        ? error.message
        : null;
  return message && MESSAGE_KEY.test(message) ? message : null;
};

/**
 * Translates any error to French: `t.has(key) ? t(key) : t("errors.generic")`.
 * A raw key never reaches the screen (docs/08-i18n.md §5).
 */
export const useErrorMessage = () => {
  const t = useTranslations();
  type MessageKey = Parameters<typeof t>[0];

  return useCallback(
    (error: unknown): string => {
      const key = getErrorMessageKey(error) as MessageKey | null;
      return key && t.has(key) ? t(key) : t("errors.generic");
    },
    [t],
  );
};
