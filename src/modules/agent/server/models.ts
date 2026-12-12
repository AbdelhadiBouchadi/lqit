import "server-only";

import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { generateText, LanguageModel } from "ai";

import { env } from "@/env";

export type ModelProvider = "google" | "groq" | "openrouter";

export interface ModelEntry {
  provider: ModelProvider;
  modelId: string;
  create: () => LanguageModel;
  providerOptions?: Parameters<typeof generateText>[0]["providerOptions"];
}

export const MODEL_ROLES = ["draft", "extract", "score", "outreach", "browse"] as const;
export type ModelRole = (typeof MODEL_ROLES)[number];

export const PROVIDER_KEY_NAMES = {
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  groq: "GROQ_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
} as const satisfies Record<ModelProvider, string>;

type ModelSlot = "flash" | "flashLite" | "groq" | "openrouter";

const keyOf = (provider: ModelProvider) => env[PROVIDER_KEY_NAMES[provider]];

// ids are overridable so a model retired from a free tier can be swapped in the task environment without a deploy
const slots = (): Record<ModelSlot, ModelEntry> => {
  const flash = env.AI_MODEL_GEMINI;
  const flashLite = env.AI_MODEL_GEMINI_LITE;
  const groq = env.AI_MODEL_GROQ;
  const openrouter = env.AI_MODEL_OPENROUTER;
  // thinking tokens count against the free daily quota and add nothing to an extraction; gemini 3 takes a level
  const google = { google: { thinkingConfig: { thinkingLevel: "minimal" as const } } };
  return {
    flash: {
      provider: "google",
      modelId: flash,
      create: () => createGoogleGenerativeAI({ apiKey: keyOf("google") })(flash),
      providerOptions: google,
    },
    flashLite: {
      provider: "google",
      modelId: flashLite,
      create: () => createGoogleGenerativeAI({ apiKey: keyOf("google") })(flashLite),
      providerOptions: google,
    },
    groq: {
      provider: "groq",
      modelId: groq,
      create: () => createGroq({ apiKey: keyOf("groq") })(groq),
      // strict mode refuses maxLength and friends, and the zod schema checks the output anyway; gpt-oss reasons
      // before it answers, and at the default effort the reasoning eats the token budget and cuts the json short
      providerOptions: { groq: { strictJsonSchema: false, reasoningEffort: "low" } },
    },
    openrouter: {
      provider: "openrouter",
      modelId: openrouter,
      create: () => createOpenRouter({ apiKey: keyOf("openrouter") }).chat(openrouter),
    },
  };
};

// free tiers only: Flash is kept for the one-off profile draft (about 20 a day), batch work runs on Flash-Lite
const ROLE_SLOTS: Record<ModelRole, readonly ModelSlot[]> = {
  draft: ["flash", "flashLite", "groq", "openrouter"],
  extract: ["flashLite", "groq", "openrouter"],
  score: ["flashLite", "groq", "openrouter"],
  outreach: ["flashLite", "groq", "openrouter"],
  // Stagehand's act, observe and extract during a deep search, through the same free chain
  browse: ["flashLite", "groq", "openrouter"],
};

export const fullModelChain = (role: ModelRole): ModelEntry[] => {
  const all = slots();
  return ROLE_SLOTS[role].map((slot) => all[slot]);
};

export const getModelChain = (role: ModelRole): ModelEntry[] =>
  fullModelChain(role).filter((entry) => !!keyOf(entry.provider));

// names only, never values: the task logs them so a key missing in one environment shows up in its runs
export const missingProviderKeys = (): string[] =>
  (Object.keys(PROVIDER_KEY_NAMES) as ModelProvider[])
    .filter((provider) => !keyOf(provider))
    .map((provider) => PROVIDER_KEY_NAMES[provider]);

export const distinctModels = (): { entry: ModelEntry; roles: ModelRole[]; hasKey: boolean }[] => {
  const byId = new Map<string, { entry: ModelEntry; roles: ModelRole[]; hasKey: boolean }>();
  for (const role of MODEL_ROLES) {
    for (const entry of fullModelChain(role)) {
      const id = `${entry.provider}:${entry.modelId}`;
      const found = byId.get(id) ?? { entry, roles: [], hasKey: !!keyOf(entry.provider) };
      found.roles.push(role);
      byId.set(id, found);
    }
  }
  return [...byId.values()];
};
