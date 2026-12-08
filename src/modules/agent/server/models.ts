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

export type AgentTask = "draft";

// free tiers only, no card on any account: Gemini Flash first, then Groq, then an OpenRouter `:free` model
const candidates = (): (ModelEntry & { hasKey: boolean })[] => [
  {
    provider: "google",
    modelId: "gemini-2.5-flash",
    hasKey: !!env.GOOGLE_GENERATIVE_AI_API_KEY,
    create: () => createGoogleGenerativeAI({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY })("gemini-2.5-flash"),
    // thinking tokens count against the free daily quota and add nothing to an extraction
    providerOptions: { google: { thinkingConfig: { thinkingBudget: 0 } } },
  },
  {
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
    hasKey: !!env.GROQ_API_KEY,
    create: () => createGroq({ apiKey: env.GROQ_API_KEY })("openai/gpt-oss-120b"),
    // strict mode refuses maxLength and friends, and the zod schema checks the output anyway
    providerOptions: { groq: { strictJsonSchema: false } },
  },
  {
    provider: "openrouter",
    modelId: "meta-llama/llama-3.3-70b-instruct:free",
    hasKey: !!env.OPENROUTER_API_KEY,
    create: () => createOpenRouter({ apiKey: env.OPENROUTER_API_KEY }).chat("meta-llama/llama-3.3-70b-instruct:free"),
  },
];

export const getModelChain = (task: AgentTask): ModelEntry[] => {
  switch (task) {
    case "draft":
      return candidates().filter((entry) => entry.hasKey);
  }
};
