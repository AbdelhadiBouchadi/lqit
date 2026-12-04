import type { LucideIcon } from "lucide-react";
import { ActivityIcon, BuildingIcon, MonitorIcon, MoonIcon, SunIcon, TargetIcon, UsersIcon } from "lucide-react";
import type { Route } from "next";

/**
 * typedRoutes only knows routes that have a page, so links to pages not built yet are asserted as `Route`. Adding the
 * page means dropping its `as Route`, and the typecheck covers the link again.
 */
export const NEW_SEARCH_HREF = "/recherches/nouvelle" as Route;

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
      { href: "/recherches" as Route, labelKey: "searches", icon: ActivityIcon, countKey: "searches" },
      { href: "/leads" as Route, labelKey: "leads", icon: UsersIcon, countKey: "leads" },
      { href: "/icp" as Route, labelKey: "icps", icon: TargetIcon, countKey: "icps" },
    ],
  },
  {
    labelKey: "account",
    items: [{ href: "/entreprise" as Route, labelKey: "company", icon: BuildingIcon }],
  },
];

export const DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] = DASHBOARD_NAV_GROUPS.flatMap((group) => group.items);

/**
 * Linked routes whose page doesn't exist yet. Production prefetches links in view, and a 404 prefetch logs a console
 * error, so links to these opt out of prefetching. A route leaves this list when its page ships.
 */
export const UNBUILT_ROUTES: ReadonlySet<string> = new Set([NEW_SEARCH_HREF, "/leads", "/icp", "/entreprise"]);

/** `prefetch` prop for a Link: off for an unbuilt route, Next's default otherwise. */
export const prefetchFor = (href: string) => (UNBUILT_ROUTES.has(href) ? false : undefined);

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
