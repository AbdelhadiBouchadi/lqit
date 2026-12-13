"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UsersIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { Controller, useForm } from "react-hook-form";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { env } from "@/env";
import { authClient } from "@/lib/auth-client";

import { AUTH_SUCCESS_REDIRECT, type AuthErrorMessageKey } from "../constants";
import { getAuthErrorMessageKey } from "../errors";
import { type SignInValues, signInSchema } from "../schemas";
import { AuthFormAlert } from "./auth-form-alert";
import { PasswordField } from "./password-field";

// public on purpose: the demo account owns nothing but seeded data, and every spending action refuses it
const DEMO_CREDENTIALS =
  env.NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL && env.NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD
    ? { email: env.NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL, password: env.NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD }
    : null;

export const SignInForm = () => {
  const t = useTranslations("auth.signIn");
  const tDemo = useTranslations("demo.signIn");
  // which button sent the last attempt: a refused demo sign-in must not mark the password field wrong
  const [source, setSource] = useState<"form" | "demo">("form");

  // Not react-hook-form's `isSubmitting`: that flips back to false when the request resolves, while the navigation is
  // still in flight. Cleared only on the error path, where the user stays on this screen.
  const [isPending, setIsPending] = useState(false);
  const [errorKey, setErrorKey] = useState<AuthErrorMessageKey | null>(null);
  const alertId = useId();

  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const signIn = async (values: SignInValues, isDemo: boolean) => {
    setErrorKey(null);
    setIsPending(true);
    setSource(isDemo ? "demo" : "form");

    let key: AuthErrorMessageKey | null;
    try {
      const { error } = await authClient.signIn.email(values);
      key = error ? getAuthErrorMessageKey(error.code, error.status) : null;
    } catch {
      // A rejection means the request never got a response (offline, DNS, aborted).
      key = "auth.errors.network";
    }
    if (key) {
      // Re-enable the fields synchronously: a disabled input can't take focus.
      flushSync(() => {
        setIsPending(false);
        setErrorKey(key);
      });
      if (key === "auth.errors.invalidCredentials" && !isDemo) {
        // the e-mail stays, the password empties and takes focus
        form.resetField("password");
        form.setFocus("password");
      }
      return;
    }

    // A full navigation, not router.push + router.refresh (the refresh cancels the pending push in Next 16.4): the
    // identity changed, so every client cache (router payloads, TanStack Query) must start empty. `isPending` stays
    // true until the new page replaces this one.
    window.location.assign(AUTH_SUCCESS_REDIRECT);
  };

  const onSubmit = (values: SignInValues) => signIn(values, false);
  const onExploreDemo = () => (DEMO_CREDENTIALS ? signIn(DEMO_CREDENTIALS, true) : undefined);

  const isDemoPending = isPending && source === "demo";
  const hasWrongCredentials = errorKey === "auth.errors.invalidCredentials" && source === "form";

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate aria-busy={isPending}>
      <FieldGroup className="gap-4">
        <Controller
          control={form.control}
          name="email"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{t("email")}</FieldLabel>
              <Input
                {...field}
                id={field.name}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                disabled={isPending}
                placeholder={t("emailPlaceholder")}
                aria-required
                aria-invalid={fieldState.invalid}
                aria-describedby={fieldState.invalid ? `${field.name}-error` : undefined}
              />
              {fieldState.invalid ? <FieldError id={`${field.name}-error`} error={fieldState.error} /> : null}
            </Field>
          )}
        />

        <PasswordField
          control={form.control}
          name="password"
          label={t("password")}
          autoComplete="current-password"
          disabled={isPending}
          invalid={hasWrongCredentials}
          errorId={alertId}
          placeholder={hasWrongCredentials ? t("passwordRetryPlaceholder") : undefined}
        />

        <AuthFormAlert id={alertId} messageKey={errorKey} />

        <Button type="submit" disabled={isPending} className="w-full">
          {isPending && !isDemoPending ? (
            <>
              <Spinner aria-hidden />
              {t("submitting")}
            </>
          ) : (
            t("submit")
          )}
        </Button>

        {DEMO_CREDENTIALS ? (
          <>
            <FieldSeparator className="text-muted-foreground">{tDemo("divider")}</FieldSeparator>
            <Button type="button" variant="outline" onClick={onExploreDemo} disabled={isPending} className="w-full">
              {isDemoPending ? <Spinner aria-hidden /> : <UsersIcon data-icon="inline-start" aria-hidden />}
              {isDemoPending ? tDemo("exploring") : tDemo("explore")}
            </Button>
          </>
        ) : null}
      </FieldGroup>
    </form>
  );
};
