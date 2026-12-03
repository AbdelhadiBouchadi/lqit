import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import messages from "@/messages/fr.json";

const SRC = path.resolve(import.meta.dirname, "..");

/** Every leaf of fr.json as [dotted.key, value]. */
const leaves = (node: unknown, prefix = ""): [string, unknown][] =>
  typeof node === "object" && node !== null && !Array.isArray(node)
    ? Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k))
    : [[prefix, node]];

const resolve = (key: string): unknown =>
  key.split(".").reduce<unknown>(
    (node, part) => (typeof node === "object" && node !== null ? (node as Record<string, unknown>)[part] : undefined),
    messages,
  );

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });

/** Keys written as string literals in src/: TRPCError messages, Zod messages, `t("errors.generic")`. */
const ERROR_KEY = /["'`]((?:errors|validation)\.[a-zA-Z0-9]+(?:\.[a-zA-Z0-9]+)*)["'`]/g;

describe("fr.json", () => {
  it("has no empty value", () => {
    const empty = leaves(messages)
      .filter(([, value]) => typeof value !== "string" || value.trim() === "")
      .map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it("has the fallback every error path ends on", () => {
    expect(typeof resolve("errors.generic")).toBe("string");
  });

  it("has every errors.* and validation.* key the code references", () => {
    const missing = new Set<string>();
    for (const file of sourceFiles(SRC)) {
      for (const [, key] of readFileSync(file, "utf8").matchAll(ERROR_KEY)) {
        if (key && typeof resolve(key) !== "string") missing.add(`${key} (${path.relative(SRC, file)})`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
