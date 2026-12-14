"use client";

import { ChevronsUpDownIcon, LogOutIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";

import { getInitials } from "../lib/get-initials";
import { ThemeMenu } from "./theme-menu";

interface Props {
  user: { name: string; email: string };
  // the shared demo account shows the designed «DE», not initials from its name
  initials?: string;
  /** `useSignOut().signOut`. Sign-out lives only here. */
  onSignOut?: () => void;
  /** `useSignOut().isSigningOut`: the item shows a spinner and ignores clicks until the page changes. */
  isSigningOut?: boolean;
}

const UserIdentity = ({ user, initials }: Pick<Props, "user" | "initials">) => (
  <>
    <Avatar className="size-[30px] rounded-md after:rounded-md">
      <AvatarFallback className="rounded-md bg-accent text-[12.5px] font-semibold text-accent-foreground">
        {initials ?? getInitials(user.name)}
      </AvatarFallback>
    </Avatar>
    <span className="grid min-w-0 flex-1 text-left leading-tight">
      <span className="truncate text-[13px] font-medium">{user.name}</span>
      <span className="truncate text-xs text-muted-foreground">{user.email}</span>
    </span>
  </>
);

export const NavUser = ({ user, initials, onSignOut, isSigningOut = false }: Props) => {
  const t = useTranslations("dashboard.user");
  const { isMobile } = useSidebar();

  return (
    <SidebarMenu className="group-data-[collapsible=icon]:items-center">
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("menu")}
            render={<SidebarMenuButton size="lg" className="h-11 aria-expanded:bg-sidebar-accent" />}
          >
            <UserIdentity user={user} initials={initials} />
            <ChevronsUpDownIcon aria-hidden className="ml-auto size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={6}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center gap-2.5 p-1.5 font-normal text-foreground">
                <UserIdentity user={user} initials={initials} />
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <ThemeMenu />
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onSignOut} disabled={isSigningOut}>
              {isSigningOut ? <Spinner aria-hidden /> : <LogOutIcon aria-hidden />}
              {t("signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
};
