"use client";

import { XIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";

import { LqitMark } from "@/components/shared/lqit-mark";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

import { NavMain } from "./nav-main";
import { NavQuota } from "./nav-quota";
import { NavUser } from "./nav-user";

type Props = ComponentProps<typeof Sidebar> & {
  /** The user's company, under «Lqit» (wired in 03-business-profile; not rendered until then). */
  companyName?: string;
  counts?: ComponentProps<typeof NavMain>["counts"];
  /** Today's searches (wired in 05-lead-searches; hidden until then). */
  quota?: ComponentProps<typeof NavQuota>;
  /** The signed-in user (wired in 02-auth; hidden until then). */
  user?: ComponentProps<typeof NavUser>["user"];
  onSignOut?: () => void;
};

/** The Lqit sidebar (shell-desktop.png): lockup, «Nouvelle recherche», the two nav groups, quota and account. */
export const AppSidebar = ({ companyName, counts, quota, user, onSignOut, ...props }: Props) => {
  const t = useTranslations();
  const { isMobile, setOpenMobile, state } = useSidebar();
  const showTooltip = state === "collapsed" && !isMobile;

  return (
    <Sidebar {...props}>
      <SidebarHeader className="group-data-[collapsible=icon]:px-0">
        <SidebarMenu className="group-data-[collapsible=icon]:items-center">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={showTooltip ? t("app.name") : undefined}
              render={<Link href="/recherches" onClick={() => isMobile && setOpenMobile(false)} />}
              className="h-11 gap-2.5 hover:bg-transparent active:bg-transparent group-data-[collapsible=icon]:p-0!"
            >
              <LqitMark className="size-8 group-data-[collapsible=icon]:size-8" />
              <span className="grid min-w-0 leading-tight">
                <span className="font-display text-base font-semibold tracking-[-0.01em]">{t("app.name")}</span>
                {companyName ? <span className="truncate text-[12.5px] text-muted-foreground">{companyName}</span> : null}
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {isMobile ? (
          // shell-mobile-sheet.png: the × sits on the backdrop side of the sheet.
          <button
            type="button"
            onClick={() => setOpenMobile(false)}
            aria-label={t("common.a11y.closeMenu")}
            className="absolute top-3 left-[calc(100%+0.75rem)] flex size-8 items-center justify-center rounded-md text-white outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <XIcon aria-hidden className="size-5" />
          </button>
        ) : null}
      </SidebarHeader>

      <SidebarContent className="gap-0">
        <NavMain counts={counts} />
      </SidebarContent>

      {quota || user ? (
        <SidebarFooter className="gap-2 group-data-[collapsible=icon]:px-0">
          {quota ? <NavQuota {...quota} /> : null}
          {user ? <NavUser user={user} onSignOut={onSignOut} /> : null}
        </SidebarFooter>
      ) : null}

      <SidebarRail aria-label={t("common.a11y.toggleSidebar")} title={t("common.a11y.toggleSidebar")} />
    </Sidebar>
  );
};
