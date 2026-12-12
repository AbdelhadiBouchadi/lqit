import type { NeedSignalKey } from "@/modules/icps/constants";
import { needScore } from "@/modules/icps/lib/need-score";
import { type DeepFindingKey, findingSignal, isVerifiedFinding } from "@/modules/deep-search/constants";
import { signalGrade } from "@/modules/leads/lib/signal-grade";
import type { SignalParams } from "@/modules/leads/schemas";

export interface ExistingSignal {
  id: string;
  kind: NeedSignalKey;
  params: SignalParams;
}

export interface FindingInput {
  key: DeepFindingKey;
  params?: SignalParams;
}

// the params a new deep-search signal is graded on, the same way a search grades it
export const findingParams = (key: DeepFindingKey, params: SignalParams = {}): SignalParams => {
  switch (key) {
    case "whatsapp_only":
      return { networks: 1, messagingOnly: true, ...params };
    case "social_no_website":
      return { networks: 1, ...params };
    default:
      return { ...params };
  }
};

export interface ScoredFindings {
  // a kind the lead didn't have yet: becomes a deep_search signal
  added: { kind: NeedSignalKey; params: SignalParams; key: DeepFindingKey }[];
  // a kind already on the lead: «déjà compté», the finding becomes extra evidence on that signal
  counted: Set<NeedSignalKey>;
  needAfter: number;
  points: Partial<Record<NeedSignalKey, number>>;
}

// the model never adds points: kinds come from our finding table, points from needScore() over every signal
export const scoreFindings = (existing: readonly ExistingSignal[], findings: readonly FindingInput[], wanted: readonly NeedSignalKey[]): ScoredFindings => {
  const have = new Set(existing.map((signal) => signal.kind));
  const added: ScoredFindings["added"] = [];
  const counted = new Set<NeedSignalKey>();
  for (const finding of findings) {
    const kind = findingSignal(finding.key);
    if (!kind) continue;
    if (have.has(kind)) {
      counted.add(kind);
      continue;
    }
    have.add(kind);
    added.push({ kind, key: finding.key, params: findingParams(finding.key, finding.params) });
  }
  const all = [...existing.map(({ kind, params }) => ({ kind, params })), ...added.map(({ kind, params }) => ({ kind, params }))];
  const score = needScore(
    all.map((signal) => ({ kind: signal.kind, points: signalGrade(signal) })),
    wanted,
  );
  return { added, counted, needAfter: score.total, points: score.points };
};

// a model reading must never reach the lead page: anything but a confirmed broken link is dropped and the rest scored again
export const keepVerified = <T extends { key: DeepFindingKey }>(
  input: { lead: { signals: readonly ExistingSignal[]; wantedSignals: readonly NeedSignalKey[] }; scored: ScoredFindings; findingKeys: readonly DeepFindingKey[]; evidence: readonly T[] },
) => {
  const dropped = input.findingKeys.filter((key) => !isVerifiedFinding(key));
  if (dropped.length === 0) return { scored: input.scored, findingKeys: input.findingKeys, evidence: input.evidence, dropped };
  const findingKeys = input.findingKeys.filter(isVerifiedFinding);
  return {
    scored: scoreFindings(input.lead.signals, findingKeys.map((key) => ({ key })), input.lead.wantedSignals),
    findingKeys,
    evidence: input.evidence.filter((item) => isVerifiedFinding(item.key)),
    dropped,
  };
};

// what the live page shows next to a finding: its provisional points, or «déjà compté»
export const findingDisplay = (key: DeepFindingKey, scored: ScoredFindings, before: Partial<Record<NeedSignalKey, number>>) => {
  const kind = findingSignal(key);
  if (!kind) return { points: 0, counted: false };
  const isNew = scored.added.some((signal) => signal.kind === kind && signal.key === key);
  if (!isNew) return { points: 0, counted: true };
  return { points: Math.max(0, (scored.points[kind] ?? 0) - (before[kind] ?? 0)), counted: false };
};
