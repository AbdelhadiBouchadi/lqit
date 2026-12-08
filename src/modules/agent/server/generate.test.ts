import { APICallError } from "ai";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { generateStructured } from "./generate";
import { AiQuotaError, decideFallback } from "./lib/fallback";
import { answering, failing } from "./testing/mock-models";

const schema = z.object({ companyName: z.string().max(80) });
const base = { schema, system: "system", prompt: "prompt" };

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

  it("throws a quota error when the chain is exhausted", async () => {
    await expect(
      generateStructured({ ...base, chain: [failing("google", 429), failing("groq", 429), failing("openrouter", 503)] }),
    ).rejects.toBeInstanceOf(AiQuotaError);
  });

  it("throws a quota error with an empty chain", async () => {
    await expect(generateStructured({ ...base, chain: [] })).rejects.toBeInstanceOf(AiQuotaError);
  });
});
