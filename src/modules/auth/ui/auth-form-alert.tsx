"use client";

import { CircleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Alert, AlertDescription } from "@/components/ui/alert";

import type { AuthErrorMessageKey } from "../constants";

interface Props {
  /** Lets the input the error is about point its `aria-describedby` here. */
  id: string;
  messageKey: AuthErrorMessageKey | null;
}

/**
 * The inline error slot between an auth form's fields and its submit button (sign-in-error.png): wrong credentials,
 * an e-mail already taken, too many attempts, no network. `role="alert"` (from Alert) announces it when it appears.
 */
export const AuthFormAlert = ({ id, messageKey }: Props) => {
  const t = useTranslations();
  if (!messageKey) return null;

  return (
    <Alert id={id} variant="destructive" data-testid="auth-form-error">
      <CircleAlertIcon aria-hidden />
      <AlertDescription>{t(messageKey)}</AlertDescription>
    </Alert>
  );
};
