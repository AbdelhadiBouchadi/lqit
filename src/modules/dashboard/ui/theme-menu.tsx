"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";

import { DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { useIsClient } from "@/hooks/use-is-client";

import { THEME_OPTIONS } from "../constants";

/**
 * The «Thème» group of a dropdown menu: Clair, Sombre, Système (docs/06-ui.md §10). Render it inside a
 * DropdownMenuContent. `theme` comes from localStorage, which the server can't read: the group's value stays `null`
 * (controlled, nothing checked) until hydration is over, so the server HTML and the first client render match.
 */
export const ThemeMenu = () => {
  const t = useTranslations("dashboard.theme");
  const { theme, setTheme } = useTheme();
  const isClient = useIsClient();

  return (
    <DropdownMenuRadioGroup value={isClient ? (theme ?? null) : null} onValueChange={(value: string) => setTheme(value)}>
      <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
      {THEME_OPTIONS.map(({ value, icon: Icon }) => (
        <DropdownMenuRadioItem key={value} value={value}>
          <Icon aria-hidden />
          {t(value)}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
};
