"use client";

import { type LucideIcon, SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";

import { DemoLock } from "@/components/shared/demo-lock";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useIsDemo } from "@/modules/dashboard/hooks/use-is-demo";

interface Props {
  remainingToday: number;
  isBusy: boolean;
  onClick: () => void;
  children: ReactNode;
  icon?: LucideIcon;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
}

export const SuggestButton = ({ remainingToday, isBusy, onClick, children, icon: Icon = SparklesIcon, variant = "outline", size }: Props) => {
  const t = useTranslations();
  const isDemo = useIsDemo();
  const button = (
    <Button variant={variant} size={size} onClick={onClick} disabled={isDemo || isBusy || remainingToday === 0}>
      {isBusy ? <Spinner aria-hidden /> : <Icon data-icon="inline-start" aria-hidden />}
      {children}
    </Button>
  );
  if (isDemo) return <DemoLock locked>{button}</DemoLock>;
  if (remainingToday > 0) return button;

  // a disabled button gets no pointer or focus events, so the wrapper carries the tooltip and the explanation
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="inline-flex rounded-lg" />}>
        {button}
        <span className="sr-only">{t("errors.icps.dailyLimit")}</span>
      </TooltipTrigger>
      <TooltipContent>{t("errors.icps.dailyLimit")}</TooltipContent>
    </Tooltip>
  );
};
