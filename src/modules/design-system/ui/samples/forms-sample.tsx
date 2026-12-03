"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { CommandSelect } from "@/components/shared/command-select";
import { FieldError } from "@/components/shared/field-error";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { SAMPLE_CITIES, SAMPLE_GOALS, SAMPLE_SECTORS } from "../../constants";

/** Every form control 03–05 will use, wired to local state only: no submit, no procedure. */
export const FormsSample = () => {
  const t = useTranslations("system.forms");
  const tBadges = useTranslations("common.badges");
  const id = useId();
  const [sectors, setSectors] = useState<string[]>(["cafe", "bakery"]);
  const [city, setCity] = useState<string | null>("casablanca");
  const [goal, setGoal] = useState<string[]>(["20"]);
  const [hasWebsite, setHasWebsite] = useState(true);

  return (
    <FieldGroup className="gap-4">
      <Field>
        <FieldLabel htmlFor={`${id}-website`}>{t("website")}</FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <InputGroupText>{t("websitePrefix")}</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput id={`${id}-website`} placeholder={t("websitePlaceholder")} inputMode="url" />
        </InputGroup>
      </Field>

      <Field>
        <div className="flex items-center gap-2">
          <FieldLabel htmlFor={`${id}-offer`}>{t("offer")}</FieldLabel>
          <Badge variant="ai">
            <SparklesIcon aria-hidden />
            {tBadges("ai")}
          </Badge>
        </div>
        <Textarea id={`${id}-offer`} placeholder={t("offerPlaceholder")} rows={3} />
      </Field>

      <Field>
        <FieldLabel htmlFor={`${id}-sectors`}>{t("sectors")}</FieldLabel>
        <CommandSelect
          id={`${id}-sectors`}
          multiple
          options={SAMPLE_SECTORS}
          value={sectors}
          onValueChange={setSectors}
        />
        <FieldDescription>{t("sectorsHint")}</FieldDescription>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${id}-city`}>{t("city")}</FieldLabel>
          <Select items={SAMPLE_CITIES} value={city} onValueChange={setCity}>
            <SelectTrigger id={`${id}-city`} className="w-full">
              <SelectValue placeholder={t("cityPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {SAMPLE_CITIES.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel id={`${id}-goal`}>{t("goal")}</FieldLabel>
          <ToggleGroup
            aria-labelledby={`${id}-goal`}
            variant="outline"
            value={goal}
            onValueChange={(next) => {
              if (next.length > 0) setGoal(next);
            }}
          >
            {SAMPLE_GOALS.map((value) => (
              <ToggleGroupItem key={value} value={value} className="font-mono tabular-nums">
                {value}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
      </div>

      <Field orientation="horizontal">
        <Checkbox id={`${id}-has-website`} checked={hasWebsite} onCheckedChange={setHasWebsite} />
        <FieldLabel htmlFor={`${id}-has-website`} className="font-normal">
          {t("hasWebsite")}
        </FieldLabel>
      </Field>

      <Field data-invalid>
        <FieldLabel htmlFor={`${id}-error`}>{t("errorField")}</FieldLabel>
        <Input id={`${id}-error`} aria-invalid aria-describedby={`${id}-error-message`} />
        <FieldError id={`${id}-error-message`} error={{ message: "validation.required" }} />
      </Field>
    </FieldGroup>
  );
};
