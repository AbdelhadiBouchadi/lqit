"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  // null while the filter is off: the chip reads «+ Signal» with a dashed border
  activeText: ReactNode | null;
  onClear: () => void;
  children: ReactNode;
}

export const FilterChip = ({ label, activeText, onClear, children }: Props) => {
  const t = useTranslations();
  const active = activeText !== null;

  return (
    <span
      className={cn(
        "inline-flex h-8 items-center rounded-md border text-[13px]",
        active ? "border-primary/40 bg-primary/10 text-primary" : "border-dashed",
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              className="inline-flex h-full items-center gap-1 rounded-md px-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            />
          }
        >
          {active ? (
            <span className="max-w-56 truncate">{activeText}</span>
          ) : (
            <>
              <PlusIcon aria-hidden className="size-3.5" />
              {label}
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">{children}</DropdownMenuContent>
      </DropdownMenu>
      {active ? (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("leads.filters.removeFilter", { label })}
          onClick={onClear}
          className="mr-1 text-primary hover:bg-primary/15 hover:text-primary"
        >
          <XIcon aria-hidden />
        </Button>
      ) : null}
    </span>
  );
};
