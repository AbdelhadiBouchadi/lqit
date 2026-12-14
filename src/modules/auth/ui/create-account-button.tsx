"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import { AUTH_SIGN_UP_PATH } from "../constants";
import { useSignOut } from "../hooks/use-sign-out";

type Props = Pick<ComponentProps<typeof Button>, "size" | "className">;

// the sign-up form sends a signed-in visitor away, so the demo session ends first
export const CreateAccountButton = ({ size, className }: Props) => {
  const t = useTranslations("demo");
  const { signOut, isSigningOut } = useSignOut({ redirectTo: AUTH_SIGN_UP_PATH });
  return (
    <Button variant="outline" size={size} className={className} onClick={signOut} disabled={isSigningOut}>
      {isSigningOut ? <Spinner aria-hidden /> : null}
      {t("createAccount")}
    </Button>
  );
};
