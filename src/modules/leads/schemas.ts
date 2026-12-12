import { z } from "zod";

import { NEED_SIGNAL_KEYS } from "@/modules/icps/constants";

import { BULK_MAX, FIT_CRITERIA, FIT_VERDICTS, LEAD_SORTS, LEAD_SOURCES, LEAD_STATUSES, MIN_SCORES, SOCIAL_KINDS } from "./constants";

export const socialLinkSchema = z.object({ kind: z.enum(SOCIAL_KINDS), url: z.string() });
export type SocialLink = z.infer<typeof socialLinkSchema>;

// keys and params only: the sentence is built in French on screen
export const fitCriterionSchema = z.object({
  key: z.enum(FIT_CRITERIA),
  verdict: z.enum(FIT_VERDICTS),
  valueKey: z.string().optional(),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});
export type FitCriterionResult = z.infer<typeof fitCriterionSchema>;

// a phone or e-mail read on the business's own pages, with the page it was on
export const siteContactSchema = z.object({ kind: z.enum(["phone", "email"]), value: z.string(), url: z.string() });
export type SiteContact = z.infer<typeof siteContactSchema>;

export type SignalParams = Record<string, string | number | boolean | null>;

const id = z.string().min(1).max(64);

// the same filters the url carries, so the page's prefetch and the view's query share one key
export const leadFiltersSchema = z.object({
  search: z.string().trim().max(120).default(""),
  minScore: z.literal(MIN_SCORES).default(0),
  signals: z.array(z.enum(NEED_SIGNAL_KEYS)).max(NEED_SIGNAL_KEYS.length).default([]),
  statuses: z.array(z.enum(LEAD_STATUSES)).max(LEAD_STATUSES.length).default([]),
  icpId: id.nullable().default(null),
  source: z.enum(LEAD_SOURCES).nullable().default(null),
  searchId: id.nullable().default(null),
  sort: z.enum(LEAD_SORTS).default("score"),
});
export type LeadFilters = z.output<typeof leadFiltersSchema>;
export type LeadFiltersInput = z.input<typeof leadFiltersSchema>;

export const leadGetManySchema = leadFiltersSchema.extend({ page: z.number().int().min(1).default(1) });
export const leadNeighborsSchema = leadFiltersSchema.extend({ id });
export const leadIdSchema = z.object({ id });

export const leadUpdateStatusSchema = z.object({ id, status: z.enum(LEAD_STATUSES) });
export const leadIdsSchema = z.object({ ids: z.array(id).min(1).max(BULK_MAX) });
export const leadUpdateStatusManySchema = leadIdsSchema.extend({ status: z.enum(LEAD_STATUSES) });

// the header exports what the filters show; the selection bar exports the rows it holds. A tagged union, so an
// empty selection is refused instead of falling through to «every lead»
export const leadExportSchema = z.discriminatedUnion("mode", [
  leadIdsSchema.extend({ mode: z.literal("selection") }),
  leadFiltersSchema.extend({ mode: z.literal("filters") }),
]);
export type LeadExportInput = z.input<typeof leadExportSchema>;
