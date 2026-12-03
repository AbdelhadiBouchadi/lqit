"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type Control, Controller, type FieldPath, type FieldValues } from "react-hook-form";

import { FieldError } from "@/components/shared/field-error";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";

import { describedBy } from "../lib/described-by";

interface Props<TValues extends FieldValues> {
  control: Control<TValues>;
  /** A path of the form's values: a typo is a compile error. */
  name: FieldPath<TValues>;
  label: string;
  /** Tells password managers whether to fill a saved password or offer to save a new one. */
  autoComplete: "current-password" | "new-password";
  disabled?: boolean;
  placeholder?: string;
  /** A permanent hint under the field («8 caractères minimum.»), hidden while a validation error shows. */
  description?: string;
  /** Marks the input invalid for an error shown elsewhere (the sign-in form's inline alert). */
  invalid?: boolean;
  /** The id of that error, added to the input's `aria-describedby` while it applies. */
  errorId?: string;
}

/**
 * The password input of the auth forms (docs/02-auth.md §5.4): a `Controller` + `Field`, and a show/hide toggle in an
 * `InputGroup`. Stays in the auth slice: no other slice has a password.
 */
export const PasswordField = <TValues extends FieldValues>({
  control,
  name,
  label,
  autoComplete,
  disabled = false,
  placeholder,
  description,
  invalid = false,
  errorId,
}: Props<TValues>) => {
  const t = useTranslations("auth.password");
  const [isVisible, setIsVisible] = useState(false);

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const ownMessageId = fieldState.invalid ? `${field.name}-error` : description ? `${field.name}-hint` : undefined;

        return (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
            <InputGroup>
              <InputGroupInput
                {...field}
                id={field.name}
                type={isVisible ? "text" : "password"}
                autoComplete={autoComplete}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                disabled={disabled}
                placeholder={placeholder}
                // aria-required, not required: the form is noValidate and Zod owns the messages.
                aria-required
                aria-invalid={fieldState.invalid || invalid}
                aria-describedby={describedBy(ownMessageId, invalid && errorId)}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-xs"
                  disabled={disabled}
                  // The label says what the click will do; no aria-pressed on top of a changing label.
                  aria-label={isVisible ? t("hide") : t("show")}
                  aria-controls={field.name}
                  onClick={() => setIsVisible((visible) => !visible)}
                >
                  {isVisible ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            {fieldState.invalid ? (
              <FieldError id={`${field.name}-error`} error={fieldState.error} />
            ) : description ? (
              <FieldDescription id={`${field.name}-hint`}>{description}</FieldDescription>
            ) : null}
          </Field>
        );
      }}
    />
  );
};
