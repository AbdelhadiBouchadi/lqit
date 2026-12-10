import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";

import type { ModelEntry, ModelProvider } from "../models";

const USAGE = {
  inputTokens: { total: 1200, noCache: 1200, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 300, text: 300, reasoning: undefined },
};

export const answering = (provider: ModelProvider, json: unknown): ModelEntry => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: typeof json === "string" ? json : JSON.stringify(json) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: USAGE,
      warnings: [],
    }),
  });
  return { provider, modelId: `mock-${provider}`, create: () => model };
};

export const throwing = (provider: ModelProvider, error: unknown): ModelEntry => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      throw error;
    },
  });
  return { provider, modelId: `mock-${provider}`, create: () => model };
};

export const failing = (provider: ModelProvider, statusCode: number, responseBody?: string): ModelEntry => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      throw new APICallError({
        message: `mock ${statusCode}`,
        url: "https://mock.invalid",
        requestBodyValues: {},
        statusCode,
        responseBody,
        isRetryable: statusCode === 429 || statusCode >= 500,
      });
    },
  });
  return { provider, modelId: `mock-${provider}`, create: () => model };
};
