"use client";

import { XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  count: number;
  /** Bulk actions: small ghost buttons («Changer le statut», «Exporter», «Supprimer»). */
  actions: ReactNode;
  onClear: () => void;
  /** `false` renders the bar in place (the /systeme sample); pages keep it floating at the bottom. */
  floating?: boolean;
  className?: string;
}

/**
 * The floating bar of bulk actions, bottom centre, on an ink surface (leads-list.png). Renders nothing until a row
 * is selected. Buttons inside pick up the inverted colours automatically.
 */
export const SelectionBar = ({ count, actions, onClear, floating = true, className }: Props) => {
  const t = useTranslations("common");

  if (count <= 0) return null;

  return (
    <div className={cn("pointer-events-none flex justify-center", floating && "fixed inset-x-0 bottom-4 z-40 px-4")}>
      <div
        role="region"
        aria-label={t("selection.count", { count })}
        className={cn(
          "pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto rounded-lg bg-foreground py-1.5 pr-1.5 pl-3.5 text-[13.5px] whitespace-nowrap text-background shadow-float",
          "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-200",
          // Ghost/outline buttons placed here: inverted text, translucent hover, a ring that shows on ink.
          "[&_[data-slot=button]]:border-transparent [&_[data-slot=button]]:bg-transparent [&_[data-slot=button]]:text-background [&_[data-slot=button]:hover]:bg-background/15 [&_[data-slot=button]:focus-visible]:ring-background/60",
          className,
        )}
      >
        <span aria-live="polite" className="font-semibold tabular-nums">
          {t("selection.count", { count })}
        </span>
        <span aria-hidden className="mx-1 h-[18px] w-px bg-background/30" />
        {actions}
        <Button variant="ghost" size="icon-sm" onClick={onClear} aria-label={t("actions.clearSelection")}>
          <XIcon aria-hidden />
        </Button>
      </div>
    </div>
  );
};
