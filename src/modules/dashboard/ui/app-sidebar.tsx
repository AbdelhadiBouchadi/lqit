"use client";

import { useQuery } from "@tanstack/react-query";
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
import { useTRPC } from "@/trpc/client";

import { NavMain } from "./nav-main";
import { NavQuota } from "./nav-quota";
import { SessionNavUser } from "./session-nav-user";

type Props = ComponentProps<typeof Sidebar> & {
  counts?: ComponentProps<typeof NavMain>["counts"];
  /** Today's searches. Hidden until lead searches exist. */
  quota?: ComponentProps<typeof NavQuota>;
};

export const AppSidebar = ({ counts, quota, ...props }: Props) => {
  const t = useTranslations();
  const trpc = useTRPC();
  // prefetched by the (dashboard) layout, so the name is there on first paint; absent until the profile exists
  const { data: summary } = useQuery(trpc.dashboard.getSummary.queryOptions());
  const companyName = summary?.companyName;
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
          // the × sits on the backdrop side of the sheet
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

      {/* The account row is always there: every (dashboard) page requires a session. */}
      <SidebarFooter className="gap-2 group-data-[collapsible=icon]:px-0">
        {quota ? <NavQuota {...quota} /> : null}
        <SessionNavUser />
      </SidebarFooter>

      <SidebarRail aria-label={t("common.a11y.toggleSidebar")} title={t("common.a11y.toggleSidebar")} />
    </Sidebar>
  );
};
