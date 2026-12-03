"use client";

import { MenuIcon, PanelLeftIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";

interface Props {
  /** The `@breadcrumb` slot. */
  breadcrumb: ReactNode;
  /** Full-width banner under the bar (the demo banner, 07-demo-and-limits). Nothing yet. */
  children?: ReactNode;
}

/**
 * The inset's header: sidebar toggle, a thin separator, the breadcrumb. Nothing else (shell-desktop.png).
 * Our own trigger instead of SidebarTrigger: a translated label, and the menu icon under 768px. Both icons are
 * rendered and switched by CSS, so the first paint is right before hydration.
 */
export const SiteHeader = ({ breadcrumb, children }: Props) => {
  const t = useTranslations("common.a11y");
  const { toggleSidebar } = useSidebar();

  return (
    <>
      <header className="flex h-(--header-height) shrink-0 items-center gap-2.5 border-b px-3 md:px-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          aria-label={t("toggleSidebar")}
          aria-keyshortcuts="Control+B Meta+B"
          className="max-md:border-border"
        >
          <MenuIcon aria-hidden className="md:hidden" />
          <PanelLeftIcon aria-hidden className="max-md:hidden" />
        </Button>
        <Separator orientation="vertical" className="h-4 data-vertical:self-auto" />
        {breadcrumb}
      </header>
      {children}
    </>
  );
};
