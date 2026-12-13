"use client";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/lib/auth-client";
import { useSignOut } from "@/modules/auth/hooks/use-sign-out";

import { NavUser } from "./nav-user";

/**
 * A same-sized placeholder holds the row while the session loads, so the footer doesn't jump. No session (expired
 * mid-visit): nothing, the next navigation goes to /connexion.
 */
export const SessionNavUser = ({ isDemo = false }: { isDemo?: boolean }) => {
  const t = useTranslations("demo.user");
  const { data, isPending } = authClient.useSession();
  const { signOut, isSigningOut } = useSignOut();

  if (isPending) {
    return (
      <div aria-hidden className="flex h-11 items-center gap-2.5 px-2 group-data-[collapsible=icon]:justify-center">
        <Skeleton className="size-[30px] shrink-0" />
        <span className="grid flex-1 gap-1.5 group-data-[collapsible=icon]:hidden">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-2.5 w-36" />
        </span>
      </div>
    );
  }

  if (!data) return null;

  return (
    <NavUser
      user={{ name: isDemo ? t("name") : data.user.name, email: data.user.email }}
      initials={isDemo ? t("initials") : undefined}
      onSignOut={signOut}
      isSigningOut={isSigningOut}
    />
  );
};
