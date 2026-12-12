import { APICallError, LoadAPIKeyError, RetryError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { attemptTimeoutMs, generateStructured } from "./generate";
import { AiQuotaError, classifyFailure, decideFallback } from "./lib/fallback";
import type { ModelEntry, ModelProvider } from "./models";
import { answering, failing, throwing } from "./testing/mock-models";

const schema = z.object({ companyName: z.string().max(80) });
const base = { schema, instructions: "instructions", prompt: "prompt" };

const apiError = (statusCode?: number) =>
  new APICallError({ message: "x", url: "https://mock.invalid", requestBodyValues: {}, statusCode });

describe("decideFallback", () => {
  it.each([429, 500, 503, 401, 403, 404])("moves on after %i", (status) => {
    expect(decideFallback(apiError(status))).toBe("next");
  });

  it.each([400, 413, 422])("stops on %i", (status) => {
    expect(decideFallback(apiError(status))).toBe("stop");
  });

  it("moves on when the provider can't be reached", () => {
    expect(decideFallback(apiError())).toBe("next");
  });

  it("stops on an error that isn't the provider's", () => {
    expect(decideFallback(new TypeError("bug"))).toBe("stop");
  });

  it("moves on after a timeout, bare or wrapped by the provider", () => {
    const timeout = new DOMException("timeout of 90000ms exceeded", "TimeoutError");
    expect(decideFallback(timeout)).toBe("next");
    const wrapped = new APICallError({ message: "x", url: "https://mock.invalid", requestBodyValues: {}, cause: timeout });
    expect(classifyFailure(wrapped)).toEqual({ reason: "timeout" });
  });

  it("moves on when a key can't be loaded", () => {
    expect(decideFallback(new LoadAPIKeyError({ message: "missing key" }))).toBe("next");
  });

  it("names gemini's RESOURCE_EXHAUSTED as quota, even inside a retry error", () => {
    const body = JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED" } });
    const quota = new APICallError({ message: "x", url: "https://mock.invalid", requestBodyValues: {}, statusCode: 429, responseBody: body });
    const retry = new RetryError({ message: "x", reason: "maxRetriesExceeded", errors: [quota] });
    expect(classifyFailure(retry)).toEqual({ reason: "quota", status: 429 });
    expect(decideFallback(retry)).toBe("next");
  });

  it("names a revoked key as auth", () => {
    expect(classifyFailure(apiError(403))).toEqual({ reason: "auth", status: 403 });
  });
});

describe("generateStructured", () => {
  it("returns the first model's answer", async () => {
    const result = await generateStructured({
      ...base,
      chain: [answering("google", { companyName: "Atlas Emballage" }), answering("groq", { companyName: "x" })],
    });
    expect(result).toMatchObject({ output: { companyName: "Atlas Emballage" }, provider: "google", fellBack: false });
    expect(result.usage.inputTokens).toBe(1200);
  });

  it("falls back to the next model on a 429", async () => {
    const result = await generateStructured({
      ...base,
      chain: [failing("google", 429), answering("groq", { companyName: "Atlas Emballage" })],
    });
    expect(result).toMatchObject({ provider: "groq", fellBack: true });
  });

  it("falls back when a model breaks the schema", async () => {
    const result = await generateStructured({
      ...base,
      chain: [answering("google", { companyName: "x".repeat(200) }), answering("groq", { companyName: "Atlas" })],
    });
    expect(result).toMatchObject({ provider: "groq", output: { companyName: "Atlas" } });
  });

  it("stops on a 400 without trying the rest", async () => {
    const groq = answering("groq", { companyName: "Atlas" });
    let groqCalled = false;
    const spied = { ...groq, create: () => ((groqCalled = true), groq.create()) };
    await expect(generateStructured({ ...base, chain: [failing("google", 400), spied] })).rejects.toSatisfy(
      (error) => APICallError.isInstance(error) && error.statusCode === 400,
    );
    expect(groqCalled).toBe(false);
  });

  it("moves on when groq's best-effort json misses the schema with a 400", async () => {
    const body = JSON.stringify({
      error: {
        message: "Generated JSON does not match the expected schema. Please adjust your prompt.",
        type: "invalid_request_error",
        code: "json_validate_failed",
      },
    });
    const result = await generateStructured({
      ...base,
      chain: [failing("groq", 400, body), answering("openrouter", { companyName: "Atlas Emballage" })],
    });
    expect(result).toMatchObject({ output: { companyName: "Atlas Emballage" }, provider: "openrouter", fellBack: true });
  });

  it("still stops on any other 400 body", async () => {
    const body = JSON.stringify({ error: { message: "bad request", type: "invalid_request_error", code: "invalid_value" } });
    await expect(
      generateStructured({ ...base, chain: [failing("groq", 400, body), answering("openrouter", { companyName: "x" })] }),
    ).rejects.toSatisfy((error) => APICallError.isInstance(error) && error.statusCode === 400);
  });

  it("throws a quota error naming every model it tried when the chain is exhausted", async () => {
    const error = await generateStructured({
      ...base,
      chain: [failing("google", 429), failing("groq", 401), failing("openrouter", 503)],
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AiQuotaError);
    expect((error as AiQuotaError).attempts.map((attempt) => attempt.reason)).toEqual(["quota", "auth", "server"]);
    expect((error as AiQuotaError).reason).toBe("failed");
  });

  it("reaches openrouter after gemini times out and groq's key is refused", async () => {
    const result = await generateStructured({
      ...base,
      chain: [
        throwing("google", new DOMException("timeout", "TimeoutError")),
        failing("groq", 401),
        answering("openrouter", { companyName: "Atlas" }),
      ],
    });
    expect(result).toMatchObject({ provider: "openrouter", fellBack: true });
    expect(result.failures.map((failure) => [failure.provider, failure.reason])).toEqual([
      ["google", "timeout"],
      ["groq", "auth"],
    ]);
  });

  it("throws a quota error with an empty chain", async () => {
    await expect(generateStructured({ ...base, chain: [] })).rejects.toBeInstanceOf(AiQuotaError);
  });
});

// a model that uses up `ms` of the clock, then times out
const slow = (provider: ModelProvider, ms: number, calls: string[]): ModelEntry => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      calls.push(provider);
      vi.setSystemTime(Date.now() + ms);
      throw new DOMException("timeout", "TimeoutError");
    },
  });
  return { provider, modelId: `mock-${provider}`, create: () => model };
};

describe("attemptTimeoutMs", () => {
  it("keeps the model timeout without a budget", () => {
    expect(attemptTimeoutMs({ timeoutMs: 30_000, elapsedMs: 500_000 })).toBe(30_000);
  });

  it("shortens an attempt to what the budget has left, minus the margin", () => {
    expect(attemptTimeoutMs({ timeoutMs: 30_000, budgetMs: 110_000, elapsedMs: 0 })).toBe(30_000);
    expect(attemptTimeoutMs({ timeoutMs: 30_000, budgetMs: 110_000, elapsedMs: 80_000 })).toBe(25_000);
  });

  it("starts nothing in the last few seconds", () => {
    expect(attemptTimeoutMs({ timeoutMs: 30_000, budgetMs: 110_000, elapsedMs: 101_000 })).toBeNull();
  });
});

describe("generateStructured with a budget", () => {
  afterEach(() => vi.useRealTimers());

  it("reaches the third model when the first two time out", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const calls: string[] = [];
    const result = await generateStructured({
      ...base,
      timeoutMs: 30_000,
      budgetMs: 110_000,
      chain: [slow("google", 30_000, calls), slow("groq", 30_000, calls), answering("openrouter", { companyName: "Atlas" })],
    });
    expect(calls).toEqual(["google", "groq"]);
    expect(result).toMatchObject({ provider: "openrouter", fellBack: true });
  });

  it("stops before a model it can't fit and names the attempts so far", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const calls: string[] = [];
    const error = await generateStructured({
      ...base,
      budgetMs: 50_000,
      chain: [slow("google", 45_000, calls), slow("groq", 1_000, calls)],
    }).catch((caught: unknown) => caught);
    expect(calls).toEqual(["google"]);
    expect(error).toBeInstanceOf(AiQuotaError);
    expect((error as AiQuotaError).attempts.map((attempt) => [attempt.provider, attempt.reason])).toEqual([["google", "timeout"]]);
    // the chain left the loop for the clock, not because every model failed
    expect((error as AiQuotaError).reason).toBe("time");
  });
});

describe("onAttempt", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is called for each model really asked, and never for one skipped by the time budget", async () => {
    let clock = 0;
    vi.spyOn(Date, "now").mockImplementation(() => clock);
    const slow: ModelEntry = {
      ...failing("google", 429),
      create: () =>
        new MockLanguageModelV4({
          doGenerate: async () => {
            clock += 6_000;
            throw apiError(429);
          },
        }),
    };
    const onAttempt = vi.fn();
    await expect(
      generateStructured({ ...base, chain: [slow, answering("groq", { companyName: "x" })], budgetMs: 10_000, onAttempt }),
    ).rejects.toBeInstanceOf(AiQuotaError);
    expect(onAttempt.mock.calls.map(([entry]) => entry.provider)).toEqual(["google"]);
  });

  it("is not called for the models after a stop error", async () => {
    const onAttempt = vi.fn();
    await expect(
      generateStructured({ ...base, chain: [failing("google", 400), answering("groq", { companyName: "x" }), answering("openrouter", { companyName: "x" })], onAttempt }),
    ).rejects.toThrow();
    expect(onAttempt).toHaveBeenCalledTimes(1);
  });
});
