"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";

import { AUTH_SIGN_OUT_REDIRECT } from "../constants";
import { getAuthErrorMessageKey } from "../errors";

/**
 * `isSigningOut` stays true after success: the control keeps its pending state until the navigation to /connexion
 * replaces the page. It is cleared only when the user stays here.
 */
export const useSignOut = ({ redirectTo = AUTH_SIGN_OUT_REDIRECT }: { redirectTo?: Route } = {}) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const t = useTranslations();
  const [isSigningOut, setIsSigningOut] = useState(false);
  // A ref, not the state: two clicks in the same frame both see the stale `isSigningOut === false`.
  const inFlight = useRef(false);

  const fail = useCallback(
    (code?: string | null, status?: number | null) => {
      inFlight.current = false;
      setIsSigningOut(false);
      toast.error(t(getAuthErrorMessageKey(code, status)));
    },
    [t],
  );

  const signOut = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsSigningOut(true);

    try {
      await authClient.signOut({
        fetchOptions: {
          onSuccess: () => {
            // The next account on this browser must not see this one's cached queries.
            queryClient.clear();
            // A client navigation, so the toast below survives it. No router.refresh(): it cancels the pending
            // navigation in Next 16.4, and /connexion is dynamic, so its (auth) layout re-reads the session anyway.
            router.replace(redirectTo);
            // leaving the demo for the sign-up form is not a sign-out the visitor asked for
            if (redirectTo === AUTH_SIGN_OUT_REDIRECT) toast.success(t("auth.signOut.success"));
          },
          onError: ({ error }) => fail(typeof error.code === "string" ? error.code : null, error.status),
        },
      });
    } catch {
      // A rejection means the request never got a response.
      fail(null, 0);
    }
  }, [fail, queryClient, redirectTo, router, t]);

  return { signOut, isSigningOut };
};
