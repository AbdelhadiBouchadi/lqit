import { z } from "zod";

import { CALL_STEP_KINDS, DRAFT_CHANNELS, DRAFT_LANGUAGES, DRAFT_LIMITS } from "./constants";

const id = z.string().min(1).max(64);

export const callStepSchema = z.object({
  kind: z.enum(CALL_STEP_KINDS),
  line: z.string().max(DRAFT_LIMITS.stepLine),
});
export type CallStep = z.infer<typeof callStepSchema>;

export const draftsByLeadSchema = z.object({ leadId: id });

export const draftRequestSchema = z.object({
  leadId: id,
  channel: z.enum(DRAFT_CHANNELS),
  language: z.enum(DRAFT_LANGUAGES),
});
export type DraftRequest = z.infer<typeof draftRequestSchema>;

// the user edits the text before copying it; status, channel and lead never change here
export const draftUpdateSchema = z.object({
  id,
  subject: z.string().trim().max(DRAFT_LIMITS.subject, { message: "validation.tooLong" }).optional(),
  body: z.string().trim().max(DRAFT_LIMITS.body, { message: "validation.tooLong" }).optional(),
  // the same five sections, in the order generation wrote them: only the lines change
  steps: z
    .array(callStepSchema)
    .length(CALL_STEP_KINDS.length)
    .refine((steps) => steps.every((step, index) => step.kind === CALL_STEP_KINDS[index]), { message: "errors.generic" })
    .optional(),
});
export type DraftUpdate = z.infer<typeof draftUpdateSchema>;

export const draftIdSchema = z.object({ id });

// model output, one schema per channel: every claim must point back at a signal id we gave
const signalIds = z
  .array(z.string().max(64))
  .max(DRAFT_LIMITS.signalIds)
  .describe("The ids of the signals the message relies on, copied exactly from the list you were given");

export const emailDraftOutputSchema = z.object({
  subject: z.string().max(DRAFT_LIMITS.subject).describe("A short, specific subject line, no clickbait, no emoji"),
  body: z
    .string()
    .max(DRAFT_LIMITS.body)
    .describe("The e-mail body, 150 words at most, ending with the signature block; paragraphs separated by a blank line"),
  signalIds,
});

export const whatsappDraftOutputSchema = z.object({
  body: z
    .string()
    .max(600)
    .describe("The WhatsApp message, 60 words at most, short paragraphs, ending with one question"),
  signalIds,
});

export const callDraftOutputSchema = z.object({
  steps: z
    .array(
      z.object({
        kind: z.enum(CALL_STEP_KINDS).describe("Which part of the call this line is"),
        line: z.string().max(DRAFT_LIMITS.stepLine).describe("What to say, one or two sentences, without quotation marks"),
      }),
    )
    .length(CALL_STEP_KINDS.length)
    .describe(`Exactly ${CALL_STEP_KINDS.length} steps, in this order: ${CALL_STEP_KINDS.join(", ")}`),
  signalIds,
});

export const DRAFT_OUTPUT_SCHEMAS = {
  email: emailDraftOutputSchema,
  whatsapp: whatsappDraftOutputSchema,
  call: callDraftOutputSchema,
} as const;
