import { z } from "zod";

import { CITY_KEYS } from "@/lib/morocco-cities";

import { ICP_LIMITS, NEED_SIGNAL_KEYS, RADIUS_STEPS, SECTOR_KEYS, TARGET_SIZES } from "./constants";

const dedupe = <T>(values: T[]) => [...new Set(values)];

const sectors = z
  .array(z.enum(SECTOR_KEYS))
  .transform(dedupe)
  .pipe(
    z
      .array(z.enum(SECTOR_KEYS))
      .min(ICP_LIMITS.sectorsMin, { message: "validation.icp.sectorsMin" })
      .max(ICP_LIMITS.sectorsMax, { message: "validation.icp.sectorsMax" }),
  );

const cities = z
  .array(z.enum(CITY_KEYS))
  .transform(dedupe)
  .pipe(
    z
      .array(z.enum(CITY_KEYS))
      .min(ICP_LIMITS.citiesMin, { message: "validation.icp.citiesMin" })
      .max(ICP_LIMITS.citiesMax, { message: "validation.icp.citiesMax" }),
  );

const radiusKm = z.literal(RADIUS_STEPS, { message: "validation.icp.radius" });

// kept in the list's order, so a saved profile reads the same whichever box was ticked first
const wantedSignals = z
  .array(z.enum(NEED_SIGNAL_KEYS))
  .transform((keys) => NEED_SIGNAL_KEYS.filter((key) => keys.includes(key)))
  .pipe(z.array(z.enum(NEED_SIGNAL_KEYS)).min(ICP_LIMITS.wantedSignalsMin, { message: "validation.icp.signalsMin" }));

export const icpFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { message: "validation.required" })
    .max(ICP_LIMITS.name, { message: "validation.tooLong" }),
  sectors,
  cities,
  radiusKm,
  targetSize: z.enum(TARGET_SIZES),
  wantedSignals,
  // true while the section still shows the AI's choice; the form clears it on the first touch
  aiSignals: z.boolean(),
  excludes: z
    .string()
    .trim()
    .max(ICP_LIMITS.excludes, { message: "validation.tooLong" })
    .transform((value) => value || null),
});

export type IcpFormInput = z.input<typeof icpFormSchema>;
export type IcpFormValues = z.output<typeof icpFormSchema>;

export const icpIdSchema = z.object({ id: z.string().min(1).max(64) });

export const icpUpdateSchema = icpFormSchema.extend(icpIdSchema.shape);

// what the model returns: allow-list keys only, every string capped; a key outside the lists fails the parse.
// the radius is a plain integer because gemini only takes string enums; it's snapped to a step afterwards
export const icpSuggestionSchema = z.object({
  name: z.string().max(ICP_LIMITS.name),
  sectors: z.array(z.enum(SECTOR_KEYS)).max(ICP_LIMITS.sectorsMax),
  cities: z.array(z.enum(CITY_KEYS)).max(ICP_LIMITS.citiesMax),
  radiusKm: z.number().int().min(1).max(100),
  targetSize: z.enum(TARGET_SIZES),
  wantedSignals: z.array(z.enum(NEED_SIGNAL_KEYS)).max(NEED_SIGNAL_KEYS.length),
  excludes: z.string().max(ICP_LIMITS.excludes),
  rationale: z.string().max(ICP_LIMITS.rationale),
});

export const icpSuggestionsSchema = z.object({
  suggestions: z.array(icpSuggestionSchema).max(ICP_LIMITS.suggestions),
});

export type IcpSuggestion = z.infer<typeof icpSuggestionSchema>;
