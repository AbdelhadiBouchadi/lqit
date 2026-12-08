"use client";

import { XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { type KeyboardEvent, useState } from "react";

import { cn } from "@/lib/utils";

import { PROFILE_LIMITS } from "../constants";

interface Props {
  id: string;
  value: readonly string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  "aria-describedby"?: string;
}

// free text, so not a combobox: Enter or a comma adds, Backspace on an empty input takes the last one back
export const StrengthsInput = ({ id, value, onChange, onBlur, disabled, invalid, ...props }: Props) => {
  const t = useTranslations();
  const [draft, setDraft] = useState("");
  const isFull = value.length >= PROFILE_LIMITS.strengths;

  const add = () => {
    const next = draft.trim().slice(0, PROFILE_LIMITS.strength);
    if (!next || isFull) return;
    if (!value.includes(next)) onChange([...value, next]);
    setDraft("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add();
    } else if (event.key === "Backspace" && draft === "" && value.length > 0) {
      event.preventDefault();
      const last = value[value.length - 1] ?? "";
      onChange(value.slice(0, -1));
      setDraft(last);
    }
  };

  return (
    <div
      data-slot="strengths-input"
      aria-invalid={invalid || undefined}
      className={cn(
        "flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-transparent p-1.5 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30",
        disabled && "pointer-events-none opacity-50",
      )}
    >
      <ul className="contents">
        {value.map((strength) => (
          <li
            key={strength}
            className="flex h-7 max-w-full items-center gap-1 rounded-md border bg-muted pr-0.5 pl-2.5 text-[13px]"
          >
            <span className="truncate">{strength}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(value.filter((item) => item !== strength))}
              aria-label={t("common.actions.remove", { label: strength })}
              className="flex size-6 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <XIcon aria-hidden className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <input
        {...props}
        id={id}
        value={draft}
        disabled={disabled || isFull}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          add();
          onBlur?.();
        }}
        maxLength={PROFILE_LIMITS.strength}
        enterKeyHint="enter"
        placeholder={isFull ? undefined : t("businessProfile.form.strengthsPlaceholder")}
        className="h-7 min-w-32 flex-1 bg-transparent px-1.5 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
      />
    </div>
  );
};
