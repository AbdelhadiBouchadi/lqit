"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MapPinIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { CommandSelect } from "@/components/shared/command-select";
import { FieldError } from "@/components/shared/field-error";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { type CityKey, MOROCCO_CITIES } from "@/lib/morocco-cities";

import { PROFILE_LIMITS, type ProfileField } from "../constants";
import { type BusinessProfileFormInput, businessProfileFormSchema } from "../schemas";
import type { BusinessProfileGetOne } from "../types";
import { AiBadge } from "./ai-badge";
import { StrengthsInput } from "./strengths-input";

interface Props {
  profile: BusinessProfileGetOne | null;
  formId: string;
  // manual mode hides every «Proposé par l'IA»
  showAiBadges: boolean;
  isPending: boolean;
  onSubmit: (values: BusinessProfileFormInput) => void;
  footer?: ReactNode;
}

const hostOf = (url: string | null) => {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

const toFormValues = (profile: BusinessProfileGetOne | null): BusinessProfileFormInput => ({
  websiteUrl: hostOf(profile?.websiteUrl ?? null),
  companyName: profile?.companyName ?? "",
  offer: profile?.offer ?? "",
  currentCustomers: profile?.currentCustomers ?? "",
  strengths: profile?.strengths ?? [],
  serviceArea: profile?.serviceArea ?? [],
});

const errorId = (name: string) => `${name}-error`;

// the parent remounts it (key) when a new draft lands, so defaults and badges start over
export const ProfileForm = ({ profile, formId, showAiBadges, isPending, onSubmit, footer }: Props) => {
  const t = useTranslations();
  const tf = useTranslations("businessProfile.form");

  // the badge leaves as soon as the user types; the server recomputes the list on save
  const [aiFields, setAiFields] = useState<readonly ProfileField[]>(showAiBadges ? (profile?.aiFields ?? []) : []);
  const edited = (field: ProfileField) => setAiFields((current) => current.filter((item) => item !== field));

  const form = useForm<BusinessProfileFormInput>({
    // raw: the procedure parses the same schema, so it gets the values as typed
    resolver: zodResolver(businessProfileFormSchema, undefined, { raw: true }),
    defaultValues: toFormValues(profile),
  });

  const cityOptions = useMemo(
    () => MOROCCO_CITIES.map((city) => ({ value: city.key, label: t(city.labelKey) })),
    [t],
  );

  const labelRow = (field: ProfileField, label: string) => (
    <div className="flex min-h-5 items-center justify-between gap-3">
      <FieldLabel htmlFor={field}>{label}</FieldLabel>
      {aiFields.includes(field) ? <AiBadge /> : null}
    </div>
  );

  const describedBy = (name: string, invalid: boolean, hint?: string) =>
    [invalid ? errorId(name) : null, hint ?? null].filter(Boolean).join(" ") || undefined;

  return (
    <form id={formId} onSubmit={form.handleSubmit(onSubmit)} noValidate aria-busy={isPending}>
      <FieldGroup className="gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="companyName"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                {labelRow("companyName", tf("companyName"))}
                <Input
                  {...field}
                  id="companyName"
                  autoComplete="organization"
                  maxLength={PROFILE_LIMITS.companyName}
                  placeholder={tf("companyNamePlaceholder")}
                  disabled={isPending}
                  aria-required
                  aria-invalid={fieldState.invalid}
                  aria-describedby={describedBy(field.name, fieldState.invalid)}
                  onChange={(event) => {
                    field.onChange(event);
                    edited("companyName");
                  }}
                />
                {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
              </Field>
            )}
          />

          <Controller
            control={form.control}
            name="websiteUrl"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex min-h-5 items-center">
                  <FieldLabel htmlFor="websiteUrl">{tf("website")}</FieldLabel>
                </div>
                <InputGroup>
                  <InputGroupAddon>
                    <InputGroupText>{tf("websitePrefix")}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    {...field}
                    id="websiteUrl"
                    inputMode="url"
                    autoComplete="url"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder={tf("websitePlaceholder")}
                    disabled={isPending}
                    aria-invalid={fieldState.invalid}
                    aria-describedby={describedBy(field.name, fieldState.invalid)}
                  />
                </InputGroup>
                {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
              </Field>
            )}
          />
        </div>

        <Controller
          control={form.control}
          name="offer"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              {labelRow("offer", tf("offer"))}
              <Textarea
                {...field}
                id="offer"
                rows={2}
                maxLength={PROFILE_LIMITS.offer}
                placeholder={tf("offerPlaceholder")}
                disabled={isPending}
                className="max-h-40 min-h-16"
                aria-required
                aria-invalid={fieldState.invalid}
                aria-describedby={describedBy(field.name, fieldState.invalid)}
                onChange={(event) => {
                  field.onChange(event);
                  edited("offer");
                }}
              />
              {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
            </Field>
          )}
        />

        <Controller
          control={form.control}
          name="currentCustomers"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              {labelRow("currentCustomers", tf("currentCustomers"))}
              <Input
                {...field}
                id="currentCustomers"
                maxLength={PROFILE_LIMITS.currentCustomers}
                placeholder={tf("currentCustomersPlaceholder")}
                disabled={isPending}
                aria-invalid={fieldState.invalid}
                aria-describedby={describedBy(field.name, fieldState.invalid)}
                onChange={(event) => {
                  field.onChange(event);
                  edited("currentCustomers");
                }}
              />
              {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
            </Field>
          )}
        />

        <Controller
          control={form.control}
          name="strengths"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              {labelRow("strengths", tf("strengths"))}
              <StrengthsInput
                id="strengths"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(next) => {
                  field.onChange(next);
                  edited("strengths");
                }}
                disabled={isPending}
                invalid={fieldState.invalid}
                aria-describedby={describedBy(field.name, fieldState.invalid, "strengths-hint")}
              />
              <FieldDescription id="strengths-hint" className="sr-only">
                {tf("strengthsHint")}
              </FieldDescription>
              {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
            </Field>
          )}
        />

        <Controller
          control={form.control}
          name="serviceArea"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              {labelRow("serviceArea", tf("serviceArea"))}
              <CommandSelect
                id="serviceArea"
                multiple
                options={cityOptions}
                value={field.value}
                onValueChange={(next) => {
                  field.onChange(next as CityKey[]);
                  edited("serviceArea");
                }}
                chipIcon={MapPinIcon}
                placeholder={tf("serviceAreaPlaceholder")}
                emptyText={tf("serviceAreaEmpty")}
                disabled={isPending}
                invalid={fieldState.invalid}
                aria-describedby={describedBy(field.name, fieldState.invalid, "serviceArea-hint")}
                className="min-h-10 p-1.5"
              />
              <FieldDescription id="serviceArea-hint">{tf("serviceAreaHint")}</FieldDescription>
              {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
            </Field>
          )}
        />

        {footer}
      </FieldGroup>
    </form>
  );
};
