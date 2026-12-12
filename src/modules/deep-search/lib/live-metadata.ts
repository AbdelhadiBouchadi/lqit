import { z } from "zod";

import { DEEP_STATUSES } from "../constants";
import { deepCurrentSchema, deepFindingSchema, deepJournalRowSchema } from "../schemas";

const queueItemSchema = z.object({
  analysisId: z.string(),
  status: z.enum(DEEP_STATUSES),
  scoreBefore: z.number().nullable(),
  scoreNow: z.number().nullable(),
});

// run metadata is written by our task, yet it crosses the network: parse it, never cast it
export const readDeepMetadata = (metadata: unknown) => {
  const parsed = z
    .object({
      journal: z.array(deepJournalRowSchema).optional(),
      findings: z.array(deepFindingSchema).optional(),
      current: deepCurrentSchema.nullable().optional(),
      queue: z.array(queueItemSchema).optional(),
    })
    .safeParse(metadata ?? {});
  return parsed.success ? parsed.data : {};
};

export type DeepMetadata = ReturnType<typeof readDeepMetadata>;
export type DeepQueueItem = z.infer<typeof queueItemSchema>;
