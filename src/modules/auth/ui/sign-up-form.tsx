"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { flushSync } from "react-dom";
import { Controller, useForm } from "react-hook-form";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

import { AUTH_SIGN_UP_REDIRECT, type AuthErrorMessageKey } from "../constants";
import { getAuthErrorMessageKey } from "../errors";
import { describedBy } from "../lib/described-by";
import { type SignUpValues, signUpSchema } from "../schemas";
import { AuthFormAlert } from "./auth-form-alert";
import { PasswordField } from "./password-field";

/** /inscription's form (docs/02-auth.md §5.3, sign-up.png). Better Auth signs the new account in (`autoSignIn`). */
export const SignUpForm = () => {
  const t = useTranslations("auth.signUp");

  // Held through the navigation, cleared only on error (see SignInForm).
  const [isPending, setIsPending] = useState(false);
  const [errorKey, setErrorKey] = useState<AuthErrorMessageKey | null>(null);
  const alertId = useId();

  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const onSubmit = async (values: SignUpValues) => {
    setErrorKey(null);
    setIsPending(true);

    let key: AuthErrorMessageKey | null;
    try {
      const { error } = await authClient.signUp.email(values);
      key = error ? getAuthErrorMessageKey(error.code, error.status) : null;
    } catch {
      // A rejection means the request never got a response (offline, DNS, aborted).
      key = "auth.errors.network";
    }
    if (key) {
      flushSync(() => {
        setIsPending(false);
        setErrorKey(key);
      });
      // The e-mail is the field to change when it's already taken.
      if (key === "auth.errors.emailTaken") form.setFocus("email");
      return;
    }

    // A full navigation, for the same reasons as SignInForm: a new identity starts with empty client caches.
    window.location.assign(AUTH_SIGN_UP_REDIRECT);
  };

  const isEmailTaken = errorKey === "auth.errors.emailTaken";

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate aria-busy={isPending}>
      <FieldGroup className="gap-4">
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>{t("name")}</FieldLabel>
              <Input
                {...field}
                id={field.name}
                autoComplete="name"
                autoFocus
                disabled={isPending}
                placeholder={t("namePlaceholder")}
                aria-required
                aria-invalid={fieldState.invalid}
                aria-describedby={fieldState.invalid ? `${field.name}-error` : undefined}
              />
              {fieldState.invalid ? <FieldError id={`${field.name}-error`} error={fieldState.error} /> : null}
            </Field>
          )}
        />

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
                disabled={isPending}
                placeholder={t("emailPlaceholder")}
                aria-required
                aria-invalid={fieldState.invalid || isEmailTaken}
                aria-describedby={describedBy(fieldState.invalid && `${field.name}-error`, isEmailTaken && alertId)}
              />
              {fieldState.invalid ? <FieldError id={`${field.name}-error`} error={fieldState.error} /> : null}
            </Field>
          )}
        />

        <PasswordField
          control={form.control}
          name="password"
          label={t("password")}
          autoComplete="new-password"
          disabled={isPending}
          description={t("passwordHint")}
        />

        <AuthFormAlert id={alertId} messageKey={errorKey} />

        <Button type="submit" disabled={isPending} className="w-full">
          {isPending ? (
            <>
              <Spinner aria-hidden />
              {t("submitting")}
            </>
          ) : (
            t("submit")
          )}
        </Button>
      </FieldGroup>
    </form>
  );
};
