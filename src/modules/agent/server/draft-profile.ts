import "server-only";

import type { CityKey } from "@/lib/morocco-cities";
import { PROFILE_LIMITS } from "@/modules/business-profile/constants";
import { type BusinessProfileDraft, businessProfileDraftSchema } from "@/modules/business-profile/schemas";

import { generateStructured } from "./generate";
import { cleanText } from "./lib/clean-text";
import { getModelChain, type ModelEntry } from "./models";
import { buildDraftProfilePrompt, DRAFT_PROFILE_SYSTEM, type PromptPage } from "./prompts/draft-profile";

export interface VerifiedEvidence {
  url: string;
  excerpt: string;
}

// loose enough for a model that swaps ’ for ' or changes case, strict on the words themselves
const comparable = (value: string) =>
  cleanText(value)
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
  const pageText = new Map(pages.map((page) => [page.url, comparable(page.text)]));
  const seen = new Set<string>();
  const verified: VerifiedEvidence[] = [];
  for (const item of evidence) {
    const text = pageText.get(item.url);
    const excerpt = cleanText(item.excerpt);
    const needle = comparable(excerpt);
    if (!text || needle.length < 8 || !text.includes(needle)) continue;
    const key = `${item.url}\n${needle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    verified.push({ url: item.url, excerpt });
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
}: {
  pages: readonly PromptPage[];
  chain?: ModelEntry[];
}) => {
  const result = await generateStructured({
    chain,
    schema: businessProfileDraftSchema,
    system: DRAFT_PROFILE_SYSTEM,
    prompt: buildDraftProfilePrompt(pages),
  });
  return { ...result, profile: sanitizeDraft(result.output, pages) };
};
