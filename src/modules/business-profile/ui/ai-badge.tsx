"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";

export const AiBadge = () => {
  const t = useTranslations("common.badges");
  return (
    <Badge variant="ai" data-testid="ai-badge">
      <SparklesIcon aria-hidden />
      {t("ai")}
    </Badge>
  );
};
