"use client";

import { AppWindowIcon } from "lucide-react";
import { useTranslations } from "next-intl";

// after the name of a lead a deep search has visited: the list header explains it once
export const AnalysedIcon = () => {
  const t = useTranslations("leads");
  return (
    <span className="inline-flex shrink-0 text-primary" title={t("analysedLabel")}>
      <AppWindowIcon aria-hidden className="size-4" />
      <span className="sr-only">{t("analysedLabel")}</span>
    </span>
  );
};
