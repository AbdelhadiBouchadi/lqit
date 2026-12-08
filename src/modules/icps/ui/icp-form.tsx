"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MapPinIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { CommandSelect } from "@/components/shared/command-select";
import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import type { CityKey } from "@/lib/morocco-cities";

import {
  DEFAULT_RADIUS_KM,
  DEFAULT_SIGNALS,
  DEFAULT_TARGET_SIZE,
  ICP_LIMITS,
  ICP_LIST_PATH,
  RADIUS_STEPS,
  type RadiusKm,
  type SectorKey,
  type SignalKey,
  TARGET_SIZES,
  type TargetSize,
} from "../constants";
import { useIcpLabels } from "../hooks/use-icp-labels";
import { applicableSignals, formatSignalTags } from "../lib/describe-icp-query";
import { type IcpFormInput, icpFormSchema } from "../schemas";
import type { IcpGetOne } from "../types";
import { QueryPanel } from "./query-panel";

interface Props {
  // edit mode when present
  icp?: IcpGetOne;
  // a new profile starts from the business profile's service area
  defaultCities?: readonly CityKey[];
  isPending: boolean;
  // edit mode resolves with the saved record, so the form can start clean from it
  onSubmit: (values: IcpFormInput) => Promise<IcpGetOne | null> | void;
  onDelete?: () => void;
  isDeleting?: boolean;
}

const toFormValues = (icp: IcpGetOne | undefined, defaultCities: readonly CityKey[]): IcpFormInput =>
  icp
    ? {
        name: icp.name,
        sectors: icp.sectors,
        cities: icp.cities,
        radiusKm: icp.radiusKm as RadiusKm,
        targetSize: icp.targetSize,
        signals: icp.signals,
        excludes: icp.excludes ?? "",
      }
    : {
        name: "",
        sectors: [],
        cities: defaultCities.slice(0, ICP_LIMITS.citiesMax),
        radiusKm: DEFAULT_RADIUS_KM,
        targetSize: DEFAULT_TARGET_SIZE,
        signals: [...DEFAULT_SIGNALS],
        excludes: "",
      };

const errorId = (name: string) => `${name}-error`;
const describedBy = (name: string, invalid: boolean, hint?: string) =>
  [invalid ? errorId(name) : null, hint ?? null].filter(Boolean).join(" ") || undefined;

export const IcpForm = ({ icp, defaultCities = [], isPending, onSubmit, onDelete, isDeleting = false }: Props) => {
  const t = useTranslations("icps.form");
  const labels = useIcpLabels();

  // a refetch (another tab saved) updates the untouched fields and keeps what the user is typing
  const values = useMemo(() => (icp ? toFormValues(icp, []) : undefined), [icp]);
  const form = useForm<IcpFormInput>({
    // raw: the procedure parses the same schema, so it gets the values as typed
    resolver: zodResolver(icpFormSchema, undefined, { raw: true }),
    defaultValues: toFormValues(icp, defaultCities),
    values,
    resetOptions: { keepDirtyValues: true },
  });

  const submit = async (input: IcpFormInput) => {
    const saved = await onSubmit(input);
    // reset() merges the form's resetOptions, so keepDirtyValues must be turned off to end up clean
    if (saved) form.reset(toFormValues(saved, []), { keepDirtyValues: false });
  };

  const sectors = useWatch({ control: form.control, name: "sectors" });
  const visibleSignals = useMemo(() => applicableSignals(sectors), [sectors]);

  const radiusItems = useMemo(
    () => RADIUS_STEPS.map((km) => ({ value: km, label: t("radiusOption", { km }) })),
    [t],
  );
  const sizeItems = useMemo(
    () => TARGET_SIZES.map((size) => ({ value: size, label: labels.targetSize(size) })),
    [labels],
  );

  const busy = isPending || isDeleting;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <form
        id="profil-cible"
        onSubmit={form.handleSubmit(submit)}
        noValidate
        aria-busy={busy}
        className="rounded-xl border bg-card p-5 sm:p-6"
      >
        <FieldGroup className="gap-6">
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="name">{t("name")}</FieldLabel>
                <Input
                  {...field}
                  id="name"
                  maxLength={ICP_LIMITS.name}
                  placeholder={t("namePlaceholder")}
                  disabled={busy}
                  aria-required
                  aria-invalid={fieldState.invalid}
                  aria-describedby={describedBy(field.name, fieldState.invalid)}
                  className="h-10"
                />
                {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
              </Field>
            )}
          />

          <Controller
            control={form.control}
            name="sectors"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="sectors">{t("sectors")}</FieldLabel>
                <CommandSelect
                  id="sectors"
                  multiple
                  options={labels.sectorOptions}
                  value={field.value}
                  onValueChange={(next) => field.onChange(next as SectorKey[])}
                  placeholder={t("sectorsPlaceholder")}
                  emptyText={t("sectorsEmpty")}
                  disabled={busy}
                  invalid={fieldState.invalid}
                  aria-describedby={describedBy(field.name, fieldState.invalid, "sectors-hint")}
                  className="min-h-10 p-1.5"
                />
                <FieldDescription id="sectors-hint">{t("sectorsHint")}</FieldDescription>
                {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
              </Field>
            )}
          />

          <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_180px]">
            <Controller
              control={form.control}
              name="cities"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="cities">{t("cities")}</FieldLabel>
                  <CommandSelect
                    id="cities"
                    multiple
                    options={labels.cityOptions}
                    value={field.value}
                    onValueChange={(next) => field.onChange(next as CityKey[])}
                    chipIcon={MapPinIcon}
                    placeholder={t("citiesPlaceholder")}
                    emptyText={t("citiesEmpty")}
                    disabled={busy}
                    invalid={fieldState.invalid}
                    aria-describedby={describedBy(field.name, fieldState.invalid, "cities-hint")}
                    className="min-h-10 p-1.5"
                  />
                  <FieldDescription id="cities-hint">{t("citiesHint")}</FieldDescription>
                  {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="radiusKm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="radiusKm">{t("radius")}</FieldLabel>
                  <Select
                    items={radiusItems}
                    value={field.value}
                    onValueChange={(next) => {
                      if (next !== null) field.onChange(next as RadiusKm);
                    }}
                    disabled={busy}
                  >
                    <SelectTrigger
                      id="radiusKm"
                      className="h-10 w-full"
                      aria-invalid={fieldState.invalid}
                      aria-describedby={describedBy(field.name, fieldState.invalid)}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {radiusItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
                </Field>
              )}
            />
          </div>

          <Controller
            control={form.control}
            name="targetSize"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="targetSize">{t("targetSize")}</FieldLabel>
                <Select
                  items={sizeItems}
                  value={field.value}
                  onValueChange={(next) => {
                    if (next !== null) field.onChange(next as TargetSize);
                  }}
                  disabled={busy}
                >
                  <SelectTrigger
                    id="targetSize"
                    className="h-10 w-full"
                    aria-describedby={describedBy(field.name, fieldState.invalid, "targetSize-hint")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sizeItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription id="targetSize-hint">{t("targetSizeHint")}</FieldDescription>
              </Field>
            )}
          />

          <Controller
            control={form.control}
            name="signals"
            render={({ field }) => {
              const toggle = (key: SignalKey, checked: boolean) =>
                field.onChange(checked ? [...field.value, key] : field.value.filter((item) => item !== key));
              return (
                <FieldSet className="gap-2.5">
                  <FieldLegend variant="label">{t("signals")}</FieldLegend>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {visibleSignals.map((signal) => {
                      const id = `signal-${signal.key}`;
                      return (
                        <label
                          key={signal.key}
                          htmlFor={id}
                          className="flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 has-data-checked:border-primary/40 has-disabled:cursor-not-allowed has-disabled:opacity-60"
                        >
                          <Checkbox
                            id={id}
                            checked={field.value.includes(signal.key)}
                            onCheckedChange={(checked) => toggle(signal.key, checked)}
                            disabled={busy}
                            className="mt-0.5"
                          />
                          <span className="grid gap-0.5">
                            <span className="text-sm font-medium">{labels.signal(signal.key)}</span>
                            {/* the main tag only: contact:website is a fallback the panel spells out */}
                            <span className="font-mono text-xs text-muted-foreground">{formatSignalTags(signal.tags)[0]}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </FieldSet>
              );
            }}
          />

          <Controller
            control={form.control}
            name="excludes"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="excludes">{t("excludes")}</FieldLabel>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  id="excludes"
                  maxLength={ICP_LIMITS.excludes}
                  placeholder={t("excludesPlaceholder")}
                  disabled={busy}
                  aria-invalid={fieldState.invalid}
                  aria-describedby={describedBy(field.name, fieldState.invalid, "excludes-hint")}
                  className="h-10"
                />
                <FieldDescription id="excludes-hint">{t("excludesHint")}</FieldDescription>
                {fieldState.invalid ? <FieldError id={errorId(field.name)} error={fieldState.error} /> : null}
              </Field>
            )}
          />

          <QueryPanel control={form.control} collapsible className="lg:hidden" />

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-3">
            {onDelete ? (
              <Button type="button" variant="destructive-outline" size="lg" onClick={onDelete} disabled={busy}>
                {isDeleting ? <Spinner aria-hidden /> : <Trash2Icon data-icon="inline-start" aria-hidden />}
                {t("delete")}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="lg"
                nativeButton={false}
                render={<Link href={ICP_LIST_PATH} />}
                aria-disabled={busy || undefined}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" size="lg" disabled={busy}>
                {isPending ? <Spinner aria-hidden /> : null}
                {isPending ? t("saving") : icp ? t("save") : t("create")}
              </Button>
            </div>
          </div>
        </FieldGroup>
      </form>

      <QueryPanel control={form.control} className="hidden lg:block" />
    </div>
  );
};
