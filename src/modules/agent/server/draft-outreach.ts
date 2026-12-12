import "server-only";

import type { NeedSignalKey } from "@/modules/icps/constants";
import type { SignalParams } from "@/modules/leads/schemas";
import { CALL_STEP_KINDS, DRAFT_LIMITS, DRAFT_MAX_DURATION_S, DRAFT_MODEL_TIMEOUT_MS } from "@/modules/outreach/constants";
import { type CallStep, DRAFT_OUTPUT_SCHEMAS } from "@/modules/outreach/schemas";

import { generateStructured, modelBudgetMs } from "./generate";
import { cleanParagraphs, cleanText } from "./lib/clean-text";
import { getModelChain, type ModelEntry } from "./models";
import { buildDraftOutreachPrompt, DRAFT_OUTREACH_SYSTEM, type DraftOutreachInput } from "./prompts/draft-outreach";

export class DraftRejectedError extends Error {
  constructor(reason: string) {
    super(`draft rejected: ${reason}`);
    this.name = "DraftRejectedError";
  }
}

const ARABIC_SCRIPT = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;

export const hasArabicScript = (value: string) => ARABIC_SCRIPT.test(value);

const seconds = (ms: unknown) => (typeof ms === "number" ? `${(ms / 1000).toFixed(1)} s` : "several seconds");

// english facts for the model, from the stored params: the french summaries are for the user
export const describeSignal = (kind: NeedSignalKey, params: SignalParams, url: string | null): string => {
  const site = url ? ` (${url})` : "";
  switch (kind) {
    case "website_missing":
      return "no website listed in its public listing";
    case "website_broken":
      return `its website${site} does not load properly${typeof params.status === "number" ? `, HTTP status ${params.status}` : ""}`;
    // only a PageSpeed run measured a phone; our own fetch timed the server's answer, nothing more
    case "website_slow":
      return params.source === "pagespeed"
        ? `its website${site} takes ${seconds(params.ms)} to show its main content on a phone`
        : `its website${site} took ${seconds(params.ms)} to answer when we loaded it`;
    case "website_no_https":
      return `its website${site} is served without HTTPS, so browsers mark it as not secure`;
    case "social_only":
      return params.siteOnly === true
        ? "its website only links out to its social pages"
        : "it relies on a social media page instead of a website";
  }
};

export interface SanitizedDraft {
  subject: string | null;
  body: string | null;
  steps: CallStep[] | null;
  signalIds: string[];
}

type DraftOutput = {
  subject?: string;
  body?: string;
  steps?: { kind: CallStep["kind"]; line: string }[];
  signalIds: string[];
};

// model output is checked before storage: unknown signal ids dropped, steps put in order, darija kept in latin letters
export const sanitizeDraft = (
  output: DraftOutput,
  { language, signalIds: known }: { language: DraftOutreachInput["language"]; signalIds: readonly string[] },
): SanitizedDraft => {
  const allowed = new Set(known);
  const signalIds = [...new Set(output.signalIds)].filter((id) => allowed.has(id)).slice(0, DRAFT_LIMITS.signalIds);

  const subject = output.subject === undefined ? null : cleanText(output.subject).slice(0, DRAFT_LIMITS.subject) || null;
  const body = output.body === undefined ? null : cleanParagraphs(output.body).slice(0, DRAFT_LIMITS.body) || null;
  let steps: CallStep[] | null = null;
  if (output.steps) {
    steps = CALL_STEP_KINDS.map((kind) => {
      const line = cleanText(output.steps?.find((step) => step.kind === kind)?.line ?? "").slice(0, DRAFT_LIMITS.stepLine);
      if (!line) throw new DraftRejectedError(`missing ${kind} step`);
      return { kind, line };
    });
  }

  if (output.steps === undefined && !body) throw new DraftRejectedError("empty body");
  if (output.subject !== undefined && !subject) throw new DraftRejectedError("empty subject");
  const text = [subject, body, ...(steps ?? []).map((step) => step.line)].join("\n");
  if (language === "darija_latin" && hasArabicScript(text)) throw new DraftRejectedError("arabic script in a latin draft");

  return { subject, body, steps, signalIds };
};

export const draftOutreach = async ({
  input,
  chain = getModelChain("outreach"),
  budgetMs = modelBudgetMs(DRAFT_MAX_DURATION_S),
}: {
  input: DraftOutreachInput;
  chain?: ModelEntry[];
  budgetMs?: number;
}) => {
  const result = await generateStructured({
    chain,
    schema: DRAFT_OUTPUT_SCHEMAS[input.channel],
    instructions: DRAFT_OUTREACH_SYSTEM(input.channel, input.language),
    prompt: buildDraftOutreachPrompt(input),
    maxOutputTokens: 1200,
    timeoutMs: DRAFT_MODEL_TIMEOUT_MS,
    budgetMs,
  });
  const draft = sanitizeDraft(result.output as DraftOutput, {
    language: input.language,
    signalIds: input.signals.map((signal) => signal.id),
  });
  return { ...result, draft };
};
