import type { LucideIcon } from "lucide-react";
import { ActivityIcon, BuildingIcon, MonitorIcon, MoonIcon, SunIcon, TargetIcon, UsersIcon } from "lucide-react";
import type { Route } from "next";

export const NEW_SEARCH_HREF: Route = "/recherches/nouvelle";

/** Keys of the `dashboard.getSummary` counts. */
export type NavCountKey = "searches" | "leads" | "icps";

export interface DashboardNavItem {
  href: Route;
  /** Key under `dashboard.nav` in fr.json. */
  labelKey: "searches" | "leads" | "icps" | "company";
  icon: LucideIcon;
  countKey?: NavCountKey;
}

export interface DashboardNavGroup {
  /** Key under `dashboard.nav.groups`. */
  labelKey: "prospecting" | "account";
  items: readonly DashboardNavItem[];
}

/** A new slice with a page adds one entry here. */
export const DASHBOARD_NAV_GROUPS: readonly DashboardNavGroup[] = [
  {
    labelKey: "prospecting",
    items: [
      { href: "/recherches", labelKey: "searches", icon: ActivityIcon, countKey: "searches" },
      { href: "/leads", labelKey: "leads", icon: UsersIcon, countKey: "leads" },
      { href: "/icp", labelKey: "icps", icon: TargetIcon, countKey: "icps" },
    ],
  },
  {
    labelKey: "account",
    items: [{ href: "/entreprise", labelKey: "company", icon: BuildingIcon }],
  },
];

export const DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] = DASHBOARD_NAV_GROUPS.flatMap((group) => group.items);

/** Mirrors SIDEBAR_COOKIE_NAME in components/ui/sidebar.tsx (not exported there): the shell reads it to restore the state. */
export const SIDEBAR_COOKIE_NAME = "sidebar_state";

/** next-themes theme names (the provider's defaults with `enableSystem`). The value is also the key under `dashboard.theme`. */
export type ThemeValue = "light" | "dark" | "system";

/** The user menu's «Thème» choices, in display order. */
export const THEME_OPTIONS: readonly { value: ThemeValue; icon: LucideIcon }[] = [
  { value: "light", icon: SunIcon },
  { value: "dark", icon: MoonIcon },
  { value: "system", icon: MonitorIcon },
];
