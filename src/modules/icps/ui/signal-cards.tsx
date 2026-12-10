"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { SIGNAL_ICONS } from "@/components/shared/signal-badge";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldDescription, FieldLegend, FieldSet } from "@/components/ui/field";
import { cn } from "@/lib/utils";

import { NEED_SIGNAL_KEYS, NEED_SIGNALS, type NeedSignalKey } from "../constants";
import { SignalPoints } from "./signal-points";

interface Props {
  value: readonly NeedSignalKey[];
  onChange: (next: NeedSignalKey[]) => void;
  aiSuggested: boolean;
  companyName: string | null;
  disabled?: boolean;
}

// «Signaux recherchés»: the last checked box can't be unticked, so need can always be scored
export const SignalCards = ({ value, onChange, aiSuggested, companyName, disabled = false }: Props) => {
  const t = useTranslations("icps");
  const tRoot = useTranslations();

  const toggle = (key: NeedSignalKey, checked: boolean) => {
    const next = checked ? [...value, key] : value.filter((item) => item !== key);
    onChange(NEED_SIGNAL_KEYS.filter((item) => next.includes(item)));
  };

  return (
    <FieldSet className="gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FieldLegend variant="label" className="mb-0">
            {t("form.signals")}
          </FieldLegend>
          {aiSuggested ? (
            <Badge variant="secondary" className="border-primary/20 bg-primary/10 font-normal text-primary">
              <SparklesIcon aria-hidden />
              {t("form.aiTag")}
            </Badge>
          ) : null}
        </div>
        <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          {t("form.signalsCount", { checked: value.length, total: NEED_SIGNALS.length })}
        </span>
      </div>
      <FieldDescription id="signals-hint">
        {companyName ? t("form.signalsHint", { company: companyName }) : t("form.signalsHintNoCompany")}
      </FieldDescription>
      <div className="grid gap-2.5 sm:grid-cols-2" role="group" aria-describedby="signals-hint">
        {NEED_SIGNALS.map((signal) => {
          const id = `signal-${signal.key}`;
          const checked = value.includes(signal.key);
          const isLast = checked && value.length === 1;
          const Icon = SIGNAL_ICONS[signal.icon];
          return (
            <label
              key={signal.key}
              htmlFor={id}
              title={isLast ? t("form.lastSignal") : undefined}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors",
                "has-data-checked:border-primary/50 has-data-checked:bg-primary/5",
                "has-disabled:cursor-not-allowed",
                "has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
              )}
            >
              <Checkbox
                id={id}
                checked={checked}
                onCheckedChange={(next) => toggle(signal.key, next)}
                disabled={disabled || isLast}
                aria-describedby={`${id}-description`}
                className="mt-0.5"
              />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="flex items-start justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    {tRoot(signal.labelKey)}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary",
                      !checked && "opacity-45",
                    )}
                  >
                    <SignalPoints points={signal.points} graded={signal.graded} />
                  </span>
                </span>
                <span id={`${id}-description`} className="text-[13px] text-pretty text-muted-foreground">
                  {tRoot(signal.descriptionKey)}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </FieldSet>
  );
};
