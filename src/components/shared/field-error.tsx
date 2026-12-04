"use client";

import { FieldError as UiFieldError } from "@/components/ui/field";
import { useErrorMessage } from "@/hooks/use-error-message";

type FieldIssue = { message?: string } | undefined;

interface Props {
  /** react-hook-form's `fieldState.error` (one issue). */
  error?: FieldIssue;
  /** Several issues (TanStack-style `field.state.meta.errors`). */
  errors?: FieldIssue[];
  id?: string;
  className?: string;
}

/**
 * Zod and procedures carry message keys («validation.required»); a key fr.json doesn't know becomes errors.generic,
 * so a raw key never reaches the screen.
 */
export const FieldError = ({ error, errors, id, className }: Props) => {
  const toMessage = useErrorMessage();
  const issues = [error, ...(errors ?? [])].filter((issue): issue is { message?: string } => Boolean(issue?.message));

  if (issues.length === 0) return null;

  return (
    <UiFieldError
      id={id}
      className={className}
      errors={issues.map((issue) => ({ message: toMessage(issue.message) }))}
    />
  );
};
