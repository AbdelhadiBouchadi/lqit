"use client";

import { ChevronDownIcon, SunMoonIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ThemeMenu } from "@/modules/dashboard/ui/theme-menu";

/**
 * The user menu's «Thème» group, behind its own button. Until 02-auth the user menu needs a session it doesn't have,
 * so /systeme is where the switch is tested; after 02-auth the user menu is the only place in the app.
 */
export const ThemeSample = () => {
  const t = useTranslations("dashboard.theme");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        <SunMoonIcon data-icon="inline-start" aria-hidden />
        {t("label")}
        <ChevronDownIcon data-icon="inline-end" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        <ThemeMenu />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
