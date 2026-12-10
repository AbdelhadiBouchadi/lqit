import { z } from "zod";

import { FIT_CRITERIA, FIT_VERDICTS, SOCIAL_KINDS } from "./constants";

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
