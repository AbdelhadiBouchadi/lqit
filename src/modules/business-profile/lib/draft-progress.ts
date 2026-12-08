import { z } from "zod";

const progressSchema = z.object({
  pages: z.array(z.object({ path: z.string(), ms: z.number() })).catch([]),
  current: z.string().nullable().catch(null),
  stage: z.enum(["reading", "drafting"]).catch("reading"),
});

export type DraftProgress = z.infer<typeof progressSchema>;
export type DraftProgressPage = DraftProgress["pages"][number];

// run metadata is whatever the task wrote: parsed, never cast
export const readDraftProgress = (metadata: unknown): DraftProgress =>
  progressSchema.catch({ pages: [], current: null, stage: "reading" }).parse(metadata ?? {});
