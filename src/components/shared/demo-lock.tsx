"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface Props {
  locked: boolean;
  // the control itself, already disabled by the caller when locked
  children: ReactNode;
  className?: string;
}

// a disabled button gets no pointer or focus events, so the wrapper carries the tooltip and the explanation
export const DemoLock = ({ locked, children, className }: Props) => {
  const t = useTranslations("demo");
  if (!locked) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className={cn("inline-flex rounded-lg", className)} />}>
        {children}
        <span className="sr-only">{t("actionDisabled")}</span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{t("actionDisabled")}</TooltipContent>
    </Tooltip>
  );
};
