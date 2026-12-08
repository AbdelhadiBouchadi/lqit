import { z } from "zod";

import { CITY_KEYS } from "@/lib/morocco-cities";

import { PROFILE_FIELDS, PROFILE_LIMITS } from "./constants";

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

// the field has an https:// addon, so people type the domain alone
export const withScheme = (value: string) => (SCHEME.test(value) ? value : `https://${value}`);

// fast feedback only: no ip literal, no localhost, http(s) only; safeFetch checks again when it connects
const websiteUrl = z
  .string()
  .trim()
  .min(1, { message: "validation.required" })
  .max(PROFILE_LIMITS.websiteUrl, { message: "validation.tooLong" })
  .transform(withScheme)
  .pipe(z.url({ protocol: /^https?$/, hostname: z.regexes.domain, message: "validation.invalidWebsite" }));

export const normalizeWebsiteUrl = (url: string): string => `https://${new URL(url).hostname.toLowerCase()}`;

export const draftFromUrlSchema = z.object({ websiteUrl: websiteUrl.transform(normalizeWebsiteUrl) });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: "validation.tooLong" })
    .transform((value) => value || null);

const requiredText = (max: number) =>
  z.string().trim().min(1, { message: "validation.required" }).max(max, { message: "validation.tooLong" });

const strength = z.string().trim().min(1).max(PROFILE_LIMITS.strength, { message: "validation.tooLong" });

export const businessProfileFormSchema = z.object({
  websiteUrl: z.union([z.literal("").transform(() => null), websiteUrl.transform(normalizeWebsiteUrl)]),
  companyName: requiredText(PROFILE_LIMITS.companyName),
  offer: requiredText(PROFILE_LIMITS.offer),
  currentCustomers: optionalText(PROFILE_LIMITS.currentCustomers),
  strengths: z
    .array(strength)
    .max(PROFILE_LIMITS.strengths, { message: "validation.tooManyStrengths" })
    .transform((values) => [...new Set(values)]),
  serviceArea: z
    .array(z.enum(CITY_KEYS))
    .max(PROFILE_LIMITS.serviceArea)
    .transform((values) => [...new Set(values)]),
});

export type BusinessProfileFormInput = z.input<typeof businessProfileFormSchema>;
export type BusinessProfileFormValues = z.output<typeof businessProfileFormSchema>;

// what the model must return; every string capped, cities from the allow-list only
export const businessProfileDraftSchema = z.object({
  companyName: z.string().max(PROFILE_LIMITS.companyName),
  offer: z.string().max(PROFILE_LIMITS.offer),
  currentCustomers: z.string().max(PROFILE_LIMITS.currentCustomers),
  strengths: z.array(z.string().max(PROFILE_LIMITS.strength)).max(PROFILE_LIMITS.draftStrengths),
  serviceArea: z.array(z.enum(CITY_KEYS)).max(PROFILE_LIMITS.serviceArea),
  evidence: z
    .array(
      z.object({
        url: z.string().max(PROFILE_LIMITS.websiteUrl * 2),
        excerpt: z.string().max(PROFILE_LIMITS.excerpt),
      }),
    )
    .max(PROFILE_LIMITS.evidence),
});

export type BusinessProfileDraft = z.infer<typeof businessProfileDraftSchema>;

export const profileFieldSchema = z.enum(PROFILE_FIELDS);

export const sourcePageSchema = z.object({
  url: z.string(),
  excerpt: z.string().nullable(),
  fetchedAt: z.string(),
});

export type SourcePage = z.infer<typeof sourcePageSchema>;
