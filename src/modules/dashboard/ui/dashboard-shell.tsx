import { cookies } from "next/headers";
import type { CSSProperties, ReactNode } from "react";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

import { SIDEBAR_COOKIE_NAME } from "../constants";
import { AppSidebar } from "./app-sidebar";
import { SiteHeader } from "./site-header";

interface Props {
  children: ReactNode;
  /** The `@breadcrumb` parallel route. */
  breadcrumb: ReactNode;
}

const SHELL_SIZES = {
  "--sidebar-width": "calc(var(--spacing) * 64)", // 256px
  // 34px + the inset variant's padding = the approved 52px rail.
  "--sidebar-width-icon": "calc(var(--spacing) * 8.5)",
  "--header-height": "calc(var(--spacing) * 12)", // 48px
} as CSSProperties;

/**
 * The app shell (dashboard-01, inset variant, sidebar-07's icon collapse): sidebar + inset with header and content.
 * Structural only: no session, no data. Restores the collapsed state from shadcn's cookie so the first paint matches.
 */
const DashboardShell = async ({ children, breadcrumb }: Props) => {
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get(SIDEBAR_COOKIE_NAME)?.value !== "false";

  return (
    <SidebarProvider defaultOpen={defaultOpen} style={SHELL_SIZES}>
      <AppSidebar variant="inset" collapsible="icon" />
      <SidebarInset className="min-w-0 md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:shadow-none">
        <SiteHeader breadcrumb={breadcrumb} />
        <div id="contenu" className="flex flex-1 flex-col gap-4 p-4 md:px-6 md:py-5">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
};

export default DashboardShell;
