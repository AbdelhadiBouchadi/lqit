import { DEEP_FINDING_KEYS, DEEP_PAUSE_REASONS, type DeepFindingKey, type DeepPauseReason } from "../constants";
import type { DeepStep } from "../schemas";

const isFinding = (key: string): key is DeepFindingKey => (DEEP_FINDING_KEYS as readonly string[]).includes(key);
const isPause = (key: string): key is DeepPauseReason => (DEEP_PAUSE_REASONS as readonly string[]).includes(key);

export type JournalLine =
  | { kind: "finding"; finding: DeepFindingKey; points: number; counted: boolean }
  | { kind: "message"; key: string; values: Record<string, string | number> }
  | { kind: "unknown" };

// booleans become "yes"/"no" for an ICU select; nulls are dropped
const toValues = (params: DeepStep["params"]) =>
  Object.fromEntries(
    Object.entries(params).flatMap(([key, value]) =>
      value === null ? [] : [[key, typeof value === "boolean" ? (value ? "yes" : "no") : value] as const],
    ),
  );

// a journal row's sentence, as a key under deepSearch.journal.messages; the page translates it
export const journalLine = (step: DeepStep): JournalLine => {
  if (step.kind === "finding") {
    if (!isFinding(step.messageKey)) return { kind: "unknown" };
    const points = typeof step.params.points === "number" ? step.params.points : 0;
    return { kind: "finding", finding: step.messageKey, points, counted: step.params.counted === true };
  }
  if (step.kind === "pause") return isPause(step.messageKey) ? { kind: "message", key: `pause.${step.messageKey}`, values: {} } : { kind: "unknown" };
  return { kind: "message", key: step.messageKey, values: toValues(step.params) };
};

