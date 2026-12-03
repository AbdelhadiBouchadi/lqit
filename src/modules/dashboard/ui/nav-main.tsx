"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

import { DASHBOARD_NAV_GROUPS, NEW_SEARCH_HREF, type NavCountKey, prefetchFor } from "../constants";
import { isActiveHref } from "../lib/is-active-href";

interface Props {
  /** Nav counts from `dashboard.getSummary` (03 onwards). A missing count isn't rendered. */
  counts?: Partial<Record<NavCountKey, number>>;
}

// Collapsed rail (52px): groups lose their side padding so the 32px buttons centre in it.
const RAIL_GROUP = "group-data-[collapsible=icon]:px-0";
const RAIL_MENU = "group-data-[collapsible=icon]:items-center";

/** «Nouvelle recherche», then the approved groups («Prospection», «Compte») with their counts. */
export const NavMain = ({ counts }: Props) => {
  const t = useTranslations("dashboard.nav");
  const format = useFormatter();
  const pathname = usePathname();
  const { isMobile, setOpenMobile, state } = useSidebar();
  // Tooltips only on the collapsed desktop rail, where labels are hidden. Elsewhere a hidden tooltip still opens on
  // keyboard focus and swallows the first Escape, so the mobile sheet would need two presses to close.
  const withTooltip = (label: string) => (state === "collapsed" && !isMobile ? label : undefined);
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <>
      <SidebarGroup className={`pt-1 pb-0 ${RAIL_GROUP}`}>
        <SidebarMenu className={RAIL_MENU}>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={withTooltip(t("newSearch"))}
              render={<Link href={NEW_SEARCH_HREF} prefetch={prefetchFor(NEW_SEARCH_HREF)} onClick={closeOnMobile} />}
              className="bg-sidebar-primary font-medium text-sidebar-primary-foreground hover:bg-[color-mix(in_oklab,var(--sidebar-primary)_86%,black)] hover:text-sidebar-primary-foreground active:bg-[color-mix(in_oklab,var(--sidebar-primary)_86%,black)] active:text-sidebar-primary-foreground"
            >
              <PlusIcon aria-hidden />
              <span>{t("newSearch")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>

      {DASHBOARD_NAV_GROUPS.map((group) => (
        <SidebarGroup key={group.labelKey} className={RAIL_GROUP}>
          <SidebarGroupLabel className="text-[12.5px] text-muted-foreground">{t(`groups.${group.labelKey}`)}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className={`gap-0.5 ${RAIL_MENU}`}>
              {group.items.map(({ href, labelKey, icon: Icon, ...item }) => {
                const isActive = isActiveHref(pathname, href);
                const count = item.countKey ? counts?.[item.countKey] : undefined;
                return (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton
                      isActive={isActive}
                      tooltip={withTooltip(t(labelKey))}
                      render={<Link
                          href={href}
                          prefetch={prefetchFor(href)}
                          aria-current={isActive ? "page" : undefined}
                          onClick={closeOnMobile}
                        />}
                      className="font-medium [&>svg]:text-muted-foreground data-active:shadow-[0_0_0_1px_var(--sidebar-border)] data-active:[&>svg]:text-sidebar-primary"
                    >
                      <Icon aria-hidden />
                      <span>{t(labelKey)}</span>
                    </SidebarMenuButton>
                    {count !== undefined ? (
                      <SidebarMenuBadge className="font-normal text-muted-foreground">
                        {format.number(count, "integer")}
                      </SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
};
