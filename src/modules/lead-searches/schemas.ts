import { z } from "zod";

import { CITY_KEYS } from "@/lib/morocco-cities";
import { NEED_SIGNAL_KEYS, SECTOR_KEYS, TARGET_SIZES } from "@/modules/icps/constants";
import { FIT_VERDICTS } from "@/modules/leads/constants";

import { LEAD_SOURCE_KEYS, SEARCH_EVENT_TYPES, STEP_KEYS, STEP_STATUSES, TARGET_COUNTS } from "./constants";

// numbers and keys only: the run page builds the French from them
const paramValue = z.union([z.number(), z.string(), z.boolean(), z.null(), z.array(z.string())]);
export const stepParamsSchema = z.record(z.string(), paramValue);
export type StepParams = z.infer<typeof stepParamsSchema>;

export const searchStepSchema = z.object({
  key: z.enum(STEP_KEYS),
  status: z.enum(STEP_STATUSES),
  startedAt: z.string().optional(),
  endedAt: z.string().optional(),
  params: stepParamsSchema,
});
export type SearchStep = z.infer<typeof searchStepSchema>;

export const searchEventSchema = z.object({
  at: z.string(),
  step: z.enum(STEP_KEYS),
  type: z.enum(SEARCH_EVENT_TYPES),
  from: z.string().nullable(),
  to: z.string().nullable(),
  reason: z.string(),
  params: stepParamsSchema.optional(),
});
export type SearchEvent = z.infer<typeof searchEventSchema>;

export const searchProgressSchema = z.object({
  steps: z.array(searchStepSchema),
  events: z.array(searchEventSchema),
});
export type SearchProgress = z.infer<typeof searchProgressSchema>;

// the profile as it was at launch: editing or deleting it later never rewrites a past search
export const icpSnapshotSchema = z.object({
  name: z.string(),
  sectors: z.array(z.enum(SECTOR_KEYS)),
  cities: z.array(z.enum(CITY_KEYS)),
  radiusKm: z.number(),
  targetSize: z.enum(TARGET_SIZES),
  wantedSignals: z.array(z.enum(NEED_SIGNAL_KEYS)),
  excludes: z.string().nullable(),
});
export type IcpSnapshot = z.infer<typeof icpSnapshotSchema>;

// what run metadata carries for «Trouvés jusqu'ici»; public data only, the token can read it
export const foundLeadSchema = z.object({
  name: z.string(),
  neighbourhood: z.string().nullable(),
  // raw, so the page builds a French label; a run published before these existed sends neither
  locality: z.string().nullable().default(null),
  cityKey: z.string().nullable().default(null),
  score: z.number(),
  topSignal: z.enum(NEED_SIGNAL_KEYS).nullable(),
  isNew: z.boolean(),
});
export type FoundLead = z.infer<typeof foundLeadSchema>;

export const leadSourcesSchema = z.array(z.enum(LEAD_SOURCE_KEYS));

const targetCount = z.literal(TARGET_COUNTS, { message: "validation.search.targetCount" });

export const leadSearchCreateSchema = z.object({
  icpId: z.string().min(1, { message: "validation.search.icpRequired" }).max(64),
  targetCount,
  // step 7: the best leads go to a live browser once the search has saved them
  deepSearchBest: z.boolean().default(false),
});
export type LeadSearchCreateInput = z.input<typeof leadSearchCreateSchema>;

export const leadSearchIdSchema = z.object({ id: z.string().min(1).max(64) });
export const leadSearchGetManySchema = z.object({ page: z.number().int().min(1).default(1) });

// model output: indexes point back at the batch we sent, every string is capped, quotes are checked against the page
export const leadExtractionBatchSchema = z.object({
  companies: z
    .array(
      z.object({
        index: z.number().int().min(0).describe("The company's number in the list you were given"),
        companyName: z
          .string()
          .max(120)
          .describe("The name the business uses for itself on its own pages, or an empty string if unclear"),
        neighbourhood: z.string().max(60).describe("The neighbourhood or district named on the pages, or an empty string"),
        branchCount: z.number().int().min(0).max(500).describe("How many locations the pages mention, 0 if not said"),
        sizeCue: z.string().max(160).describe("A short English note on size (staff, branches, a chain), or empty"),
        copyrightYear: z.number().int().min(0).max(2100).describe("The latest copyright year in the footer, 0 if none"),
        onlySocialLinks: z
          .boolean()
          .describe("True when the site is only a placeholder pointing to a Facebook or Instagram page"),
      }),
    )
    .max(10),
});
export type LeadExtractionBatch = z.infer<typeof leadExtractionBatchSchema>;

export const leadScoreBatchSchema = z.object({
  leads: z
    .array(
      z.object({
        index: z.number().int().min(0).describe("The company's number in the list you were given"),
        sector: z.enum(FIT_VERDICTS).describe("Does its activity match the profile's sectors"),
        size: z.enum(FIT_VERDICTS).describe("Does its size match the profile's target size; unknown when nothing says"),
        notes: z.enum(FIT_VERDICTS).describe("Does it respect the profile's notes; unknown when there are none"),
        reason: z
          .string()
          .max(400)
          .describe("One short paragraph in French explaining the fit and the signals found; no number, no invented facts"),
      }),
    )
    .max(10),
});
export type LeadScoreBatch = z.infer<typeof leadScoreBatchSchema>;
