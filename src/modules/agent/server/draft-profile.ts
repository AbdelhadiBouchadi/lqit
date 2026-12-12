import "server-only";

import type { CityKey } from "@/lib/morocco-cities";
import { PROFILE_DRAFT_MAX_DURATION_S, PROFILE_LIMITS } from "@/modules/business-profile/constants";
import { type BusinessProfileDraft, businessProfileDraftSchema } from "@/modules/business-profile/schemas";

import { generateStructured, modelBudgetMs } from "./generate";
import { cleanText } from "./lib/clean-text";
import { getModelChain, type ModelEntry } from "./models";
import { buildDraftProfilePrompt, DRAFT_PROFILE_SYSTEM, presentUrl, type PromptPage } from "./prompts/draft-profile";

export interface VerifiedEvidence {
  url: string;
  excerpt: string;
}

// loose enough for a model that swaps ’ for ' or changes case, strict on the words themselves; `<` and `>` become
// spaces as they did in the prompt, so a quote of «Commandes < 100 unités» still matches
const comparable = (value: string) =>
  cleanText(value.replace(/[<>]/g, " "))
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»„]/g, '"')
    .replace(/\s*"\s*/g, '"')
    .replace(/[.…]+$/, "");

// a quote counts only if it comes from a page fetched in this run and appears in that page's text
export const verifyEvidence = (
  evidence: BusinessProfileDraft["evidence"],
  pages: readonly PromptPage[],
): VerifiedEvidence[] => {
  // the model may echo the url as the prompt showed it (`&` as %26): both spellings lead to the fetched one
  const byUrl = new Map<string, { url: string; text: string }>();
  for (const page of pages) {
    const entry = { url: page.url, text: comparable(page.text) };
    byUrl.set(presentUrl(page.url), entry);
    byUrl.set(page.url, entry);
  }
  const seen = new Set<string>();
  const verified: VerifiedEvidence[] = [];
  for (const item of evidence) {
    const page = byUrl.get(item.url);
    const excerpt = cleanText(item.excerpt);
    const needle = comparable(excerpt);
    if (!page || needle.length < 8 || !page.text.includes(needle)) continue;
    const key = `${page.url}\n${needle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    verified.push({ url: page.url, excerpt });
  }
  return verified;
};

export interface DraftedProfile {
  companyName: string | null;
  offer: string | null;
  currentCustomers: string | null;
  strengths: string[];
  serviceArea: CityKey[];
  evidence: VerifiedEvidence[];
}

const textOrNull = (value: string) => cleanText(value) || null;

export const sanitizeDraft = (draft: BusinessProfileDraft, pages: readonly PromptPage[]): DraftedProfile => ({
  companyName: textOrNull(draft.companyName),
  offer: textOrNull(draft.offer),
  currentCustomers: textOrNull(draft.currentCustomers),
  strengths: [...new Set(draft.strengths.map(cleanText).filter(Boolean))].slice(0, PROFILE_LIMITS.draftStrengths),
  serviceArea: [...new Set(draft.serviceArea)],
  evidence: verifyEvidence(draft.evidence, pages),
});

export const draftBusinessProfile = async ({
  pages,
  chain = getModelChain("draft"),
  budgetMs = modelBudgetMs(PROFILE_DRAFT_MAX_DURATION_S),
}: {
  pages: readonly PromptPage[];
  chain?: ModelEntry[];
  budgetMs?: number;
}) => {
  const result = await generateStructured({
    chain,
    schema: businessProfileDraftSchema,
    instructions: DRAFT_PROFILE_SYSTEM,
    prompt: buildDraftProfilePrompt(pages),
    budgetMs,
  });
  return { ...result, profile: sanitizeDraft(result.output, pages) };
};
