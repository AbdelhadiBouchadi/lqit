import { z } from "zod";

import { DEEP_STATUSES, type DeepControl, type DeepPauseReason } from "../constants";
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

type ControlView = { control: DeepControl; pauseReason: DeepPauseReason | null };

// the run's copy is fresher, except after «Prendre la main»: the row says so at once, the run within a poll
export const controlOf = (row: ControlView, current: ControlView | null): ControlView => {
  if (row.control === "user" && row.pauseReason === "user") return { control: "user", pauseReason: "user" };
  return { control: current?.control ?? row.control, pauseReason: current ? current.pauseReason : row.pauseReason };
};
export type DeepQueueItem = z.infer<typeof queueItemSchema>;
