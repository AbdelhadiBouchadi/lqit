import { z } from "zod";

import { foundLeadSchema, searchProgressSchema } from "../schemas";

const countersSchema = z.object({
  aiRequests: z.number(),
  pagesFetched: z.number(),
  sitesChecked: z.number(),
  leadsNew: z.number(),
  leadsKnown: z.number(),
});

// run metadata is written by our task, yet it crosses the network: parse it, never cast it
export const readRunMetadata = (metadata: unknown) => {
  const parsed = z
    .object({
      progress: searchProgressSchema.optional(),
      counters: countersSchema.partial().optional(),
      found: z.array(foundLeadSchema).optional(),
    })
    .safeParse(metadata ?? {});
  return parsed.success ? parsed.data : {};
};

export type RunMetadata = ReturnType<typeof readRunMetadata>;
