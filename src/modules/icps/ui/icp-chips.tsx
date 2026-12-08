"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface Props {
  items: readonly string[];
  // past this, the rest folds into «+N» so the table keeps its last column on screen
  max?: number;
  className?: string;
}

export const IcpChips = ({ items, max = items.length, className }: Props) => {
  const t = useTranslations("icps");
  const format = useFormatter();
  const shown = items.slice(0, max);
  const hidden = items.slice(max);

  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-1.5", className)}>
      {shown.map((item) => (
        <Badge key={item} variant="secondary" className="max-w-44 border font-normal">
          <span className="truncate">{item}</span>
        </Badge>
      ))}
      {hidden.length > 0 ? (
        <Badge
          variant="secondary"
          className="border font-normal text-muted-foreground"
          title={format.list(hidden, "and")}
          aria-label={t("moreLabel", { count: hidden.length, items: format.list(hidden, "and") })}
        >
          {t("more", { count: hidden.length })}
        </Badge>
      ) : null}
    </span>
  );
};
