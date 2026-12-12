import { z } from "zod";

import { DEEP_BATCH_MAX, DEEP_CONTROLS, DEEP_FINDING_KEYS, DEEP_PAUSE_REASONS, DEEP_STEP_KINDS, DEEP_STEPS_MAX } from "./constants";

const id = z.string().min(1).max(64);

// numbers and short keys only: the journal sentence is built in French on screen
const stepParam = z.union([z.string().max(200), z.number(), z.boolean(), z.null()]);
export const deepStepParamsSchema = z.record(z.string(), stepParam);
export type DeepStepParams = z.infer<typeof deepStepParamsSchema>;

export const deepStepSchema = z.object({
  // seconds since the session started
  at: z.number().min(0),
  kind: z.enum(DEEP_STEP_KINDS),
  messageKey: z.string().max(60),
  params: deepStepParamsSchema,
  url: z.string().max(500).optional(),
});
export type DeepStep = z.infer<typeof deepStepSchema>;
export const deepStepsSchema = z.array(deepStepSchema).max(DEEP_STEPS_MAX);

// a finding as the live page shows it: the points are provisional until the run writes the lead
export const deepFindingSchema = z.object({
  analysisId: z.string(),
  key: z.enum(DEEP_FINDING_KEYS),
  points: z.number().int().min(0),
  counted: z.boolean(),
});
export type DeepFinding = z.infer<typeof deepFindingSchema>;

export const deepCurrentSchema = z.object({
  analysisId: z.string(),
  startedAt: z.string().nullable(),
  control: z.enum(DEEP_CONTROLS),
  pauseReason: z.enum(DEEP_PAUSE_REASONS).nullable(),
});
export type DeepCurrent = z.infer<typeof deepCurrentSchema>;

export const deepJournalRowSchema = deepStepSchema.extend({ analysisId: z.string() });
export type DeepJournalRow = z.infer<typeof deepJournalRowSchema>;

export const deepStartSchema = z.object({ leadIds: z.array(id).min(1).max(DEEP_BATCH_MAX) });
export const deepStartBestSchema = z.object({ searchId: id });
export const deepBatchIdSchema = z.object({ batchId: id });
export const deepSearchIdSchema = z.object({ searchId: id });
export const deepAnalysisIdSchema = z.object({ analysisId: id });
export const deepLeadIdSchema = z.object({ leadId: id });

export const runDeepSearchPayload = z.object({ batchId: id, userId: id });
export type RunDeepSearchPayload = z.infer<typeof runDeepSearchPayload>;
